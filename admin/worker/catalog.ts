import {
  categoryInput,
  productInput,
  normalized,
  Invalid,
  type Catalog,
  type Category,
  type Product,
  type Variant,
  type Snapshot,
} from "../catalog.ts";

export class Conflict extends Error {}
const changed =
  "A tartalom időközben változott. Frissítsd a listát, majd ellenőrizd az adatokat.";
function rethrow(error: unknown): never {
  const details = String(error);
  if (details.includes("catalog_variant.sku_key"))
    throw new Conflict(
      "A cikkszámot már használja egy másik termék. Az archivált termékeket is ellenőrizd.",
    );
  if (details.includes("category_name_group"))
    throw new Conflict("Már van ilyen nevű kategória ezen a szinten.");
  if (/FOREIGN KEY|UNIQUE constraint/.test(details))
    throw new Conflict(changed);
  throw error;
}
export function catalogStore(db: D1Database) {
  const sql = (q: string, ...args: (string | number | null)[]) =>
    args.length ? db.prepare(q).bind(...args) : db.prepare(q);
  return {
    async list(): Promise<Catalog> {
      const [categories, products, variants] = await db.batch([
        sql(
          "SELECT id,parent,name,icon,image,position,revision FROM catalog_category ORDER BY position,name_key",
        ),
        sql(
          "SELECT id,category,name,description,image,unit,documents,state,revision,updated FROM catalog_product ORDER BY sort_order,id",
        ),
        sql(
          "SELECT product,sku,size,color,detail,price FROM catalog_variant ORDER BY product,position",
        ),
      ]);
      const grouped = new Map<string, Variant[]>();
      for (const { product, ...v } of variants.results as (Variant & {
        product: string;
      })[]) {
        const list = grouped.get(product) ?? [];
        list.push(v);
        grouped.set(product, list);
      }
      return {
        categories: categories.results as Category[],
        products: (products.results as Record<string, unknown>[]).map(
          (p) =>
            ({
              ...p,
              documents: JSON.parse(String(p.documents)),
              variants: grouped.get(String(p.id)) ?? [],
            }) as Product,
        ),
      };
    },
    async reorderCategories(input: {
      parent: string | null;
      order: Pick<Category, "id" | "revision">[];
    }) {
      const valid = (id: unknown) =>
        typeof id === "string" && /^[\w-]{1,64}$/.test(id);
      if (
        !input ||
        (input.parent !== null && !valid(input.parent)) ||
        !Array.isArray(input.order) ||
        input.order.length < 2 ||
        input.order.length > 9999 ||
        input.order.some(
          (c) =>
            !c ||
            !valid(c.id) ||
            !Number.isSafeInteger(c.revision) ||
            c.revision < 1,
        ) ||
        new Set(input.order.map((c) => c.id)).size !== input.order.length
      )
        throw new Invalid("Érvénytelen kategóriasorrend.");
      // Verify the complete sibling set and its versions before changing any position.
      const result = await sql(
        `WITH wanted AS MATERIALIZED (
        SELECT json_extract(value,'$.id') id,json_extract(value,'$.revision') revision,key+1 position FROM json_each(?)
      ), verified AS MATERIALIZED (
        SELECT count(*) AS total,count(w.id) AS matched FROM catalog_category c LEFT JOIN wanted w ON c.id=w.id AND c.revision=w.revision WHERE c.parent IS ?
      )
      UPDATE catalog_category SET position=w.position,revision=catalog_category.revision+1
      FROM wanted w,verified v WHERE catalog_category.id=w.id AND v.total=v.matched AND v.total=?`,
        JSON.stringify(
          input.order.map(({ id, revision }) => ({ id, revision })),
        ),
        input.parent,
        input.order.length,
      ).run();
      if (!result.meta.changes) throw new Conflict(changed);
    },
    async category(input: Category) {
      const c = categoryInput(input);
      const fields = [
        c.parent,
        c.name,
        normalized(c.name),
        c.icon,
        c.image,
        c.position,
      ];
      // Check depth and children in the same statement as the mutation.
      const allowed =
        "(? IS NULL OR (EXISTS(SELECT 1 FROM catalog_category WHERE id=? AND parent IS NULL) AND NOT EXISTS(SELECT 1 FROM catalog_category WHERE parent=?)))";
      const guard = [c.parent, c.parent, c.id];
      const stmt = c.revision
        ? sql(
            "UPDATE catalog_category SET parent=?,name=?,name_key=?,icon=?,image=?,position=?,revision=revision+1 WHERE id=? AND revision=? AND " +
              allowed,
            ...fields,
            c.id,
            c.revision,
            ...guard,
          )
        : sql(
            "INSERT INTO catalog_category(id,parent,name,name_key,icon,image,position) SELECT ?,?,?,?,?,?,? WHERE " +
              allowed,
            c.id,
            ...fields,
            ...guard,
          );
      try {
        if (!(await stmt.run()).meta.changes)
          throw new Conflict(
            "A kategória elavult, vagy a mozgatás harmadik szintet hozna létre.",
          );
      } catch (e) {
        rethrow(e);
      }
    },
    async removeCategory(input: Category) {
      const c = categoryInput(input);
      const result = await sql(
        "DELETE FROM catalog_category WHERE id=? AND revision=? AND NOT EXISTS(SELECT 1 FROM catalog_category WHERE parent=?) AND NOT EXISTS(SELECT 1 FROM catalog_product WHERE category=?)",
        c.id,
        c.revision,
        c.id,
        c.id,
      ).run();
      if (!result.meta.changes)
        throw new Conflict(
          "Csak üres, változatlan kategória törölhető. Ellenőrizd az archivált termékeket is.",
        );
    },
    async move(
      input: {
        id: string;
        revision: number;
        category: string;
        before: string | null;
      },
      editor: string,
    ) {
      const valid = (v: unknown) =>
        typeof v === "string" && /^[\w-]{1,64}$/.test(v);
      if (
        !input ||
        !valid(input.id) ||
        !valid(input.category) ||
        !Number.isSafeInteger(input.revision) ||
        input.revision < 1 ||
        (input.before !== null &&
          (!valid(input.before) || input.id === input.before))
      )
        throw new Invalid("Érvénytelen áthelyezés.");
      const { id, category, before, revision } = input,
        token = crypto.randomUUID(),
        updated = new Date().toISOString();
      // Reserve a position before the anchor. A stale write fails the history insert and rolls back both statements.
      try {
        await db.batch([
          sql(
            `WITH anchor AS MATERIALIZED (SELECT sort_order FROM catalog_product WHERE id=? AND category=?)
        UPDATE catalog_product SET sort_order=sort_order+1 WHERE category=? AND sort_order >= (SELECT sort_order FROM anchor)`,
            before,
            category,
            category,
          ),
          sql(
            `UPDATE catalog_product SET category=?,sort_order=CASE WHEN ? IS NULL THEN (SELECT max(sort_order)+1 FROM catalog_product)
          ELSE (SELECT sort_order-1 FROM catalog_product WHERE id=? AND category=?) END,
          revision=revision+1,updated=?,editor=?,write_id=? WHERE id=? AND revision=?`,
            category,
            before,
            before,
            category,
            updated,
            editor,
            token,
            id,
            revision,
          ),
          sql(
            `INSERT INTO catalog_history(product,revision,updated,editor,snapshot)
          VALUES((SELECT id FROM catalog_product WHERE write_id=?),?,?,?,
          (SELECT json_set(snapshot,'$.category',?,'$.updated',?,'$.revision',?) FROM catalog_history WHERE product=? AND revision=?))`,
            token,
            revision + 1,
            updated,
            editor,
            category,
            updated,
            revision + 1,
            id,
            revision,
          ),
        ]);
      } catch (e) {
        if (String(e).includes("NOT NULL constraint"))
          throw new Conflict(changed);
        rethrow(e);
      }
    },
    async history(id: string): Promise<Snapshot[]> {
      const result = await sql(
        "SELECT revision,updated,editor,snapshot FROM catalog_history WHERE product=? ORDER BY revision DESC LIMIT 20",
        id,
      ).all<Omit<Snapshot, "snapshot"> & { snapshot: string }>();
      return result.results.map((item) => ({
        ...item,
        snapshot: JSON.parse(item.snapshot),
      }));
    },
    async save(inputs: Product[], editor: string) {
      if (!Array.isArray(inputs) || !inputs.length || inputs.length > 10)
        throw new Invalid("Egyszerre 1–10 terméket menthetsz.");
      const rows = inputs.map(productInput);
      if (new Set(rows.map((p) => p.id)).size !== rows.length)
        throw new Invalid("Egy termék csak egyszer szerepelhet.");
      const known = new Set<string>();
      for (const p of rows)
        for (const variant of p.variants) {
          const key = normalized(variant.sku);
          if (known.has(key))
            throw new Invalid("Ismétlődő cikkszám: " + variant.sku);
          known.add(key);
        }
      const updated = new Date().toISOString();
      const writes = rows.flatMap((p) => {
        const token = crypto.randomUUID();
        const values = [
          p.category,
          p.name,
          p.description,
          p.image,
          p.unit,
          JSON.stringify(p.documents),
          p.state,
          updated,
          editor,
          token,
        ];
        const variants = JSON.stringify(
          p.variants.map((v) => ({ ...v, key: normalized(v.sku) })),
        );
        // A stale update must abort the entire batch, including any earlier products.
        const save = p.revision
          ? sql(
              "UPDATE catalog_product SET sort_order=CASE WHEN category=? THEN sort_order ELSE (SELECT max(sort_order)+1 FROM catalog_product) END,category=?,name=?,description=?,image=?,unit=?,documents=?,state=?,updated=?,editor=?,write_id=?,revision=revision+1 WHERE id=? AND revision=?",
              p.category,
              ...values,
              p.id,
              p.revision,
            )
          : sql(
              "INSERT INTO catalog_product(sort_order,category,name,description,image,unit,documents,state,updated,editor,write_id,id) VALUES((SELECT coalesce(max(sort_order),0)+1 FROM catalog_product),?,?,?,?,?,?,?,?,?,?,?)",
              ...values,
              p.id,
            );
        return [
          save,
          sql(
            "INSERT INTO catalog_history(product,revision,updated,editor,snapshot) VALUES((SELECT id FROM catalog_product WHERE write_id=?),?,?,?,?)",
            token,
            p.revision + 1,
            updated,
            editor,
            JSON.stringify({ ...p, revision: p.revision + 1, updated }),
          ),
          sql("DELETE FROM catalog_variant WHERE product=?", p.id),
          sql(
            `INSERT INTO catalog_variant(product,position,sku,sku_key,size,color,detail,price)
        SELECT ?,key,json_extract(value,'$.sku'),json_extract(value,'$.key'),json_extract(value,'$.size'),json_extract(value,'$.color'),json_extract(value,'$.detail'),json_extract(value,'$.price') FROM json_each(?)`,
            p.id,
            variants,
          ),
        ];
      });
      try {
        await db.batch(writes);
      } catch (e) {
        if (String(e).includes("catalog_history.product"))
          throw new Conflict(changed);
        rethrow(e);
      }
    },
  };
}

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
          "SELECT id,category,name,description,image,unit,documents,state,revision,updated FROM catalog_product ORDER BY updated DESC,id",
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
              "UPDATE catalog_product SET category=?,name=?,description=?,image=?,unit=?,documents=?,state=?,updated=?,editor=?,write_id=?,revision=revision+1 WHERE id=? AND revision=?",
              ...values,
              p.id,
              p.revision,
            )
          : sql(
              "INSERT INTO catalog_product(category,name,description,image,unit,documents,state,updated,editor,write_id,id) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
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

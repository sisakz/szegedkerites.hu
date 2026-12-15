import { Invalid } from "../catalog.ts";
import { catalogDigest, previewCatalog, type Release } from "../preview.ts";
import { catalogStore, Conflict } from "./catalog.ts";

const stale = "A katalógus vagy a kiadás megváltozott. Frissítsd az adatokat.";
const invalid = "Érvénytelen kiadási művelet.";

export function releases(db: D1Database) {
  async function history() {
    const rows = await db.prepare(
      "SELECT revision,created,source,digest,total FROM catalog_release ORDER BY revision DESC LIMIT 20",
    ).all<Release>();
    return rows.results;
  }
  async function current() {
    const row = await db.prepare(
      "SELECT revision,payload FROM catalog_release ORDER BY revision DESC LIMIT 1",
    ).first<{revision:number;payload:string|null}>();
    return {revision:row?.revision ?? 0, catalog:row?.payload ? JSON.parse(row.payload) : null};
  }
  async function change(input: unknown, editor: string) {
    if (!input || typeof input !== "object") throw new Invalid(invalid);
    const {action,revision,digest,source} = input as Record<string,unknown>;
    const head = (await history())[0];
    if (revision !== (head?.revision ?? 0)) throw new Conflict(stale);
    let payload: string | null = null;
    let fingerprint: string | null = null;
    let total = 0;
    let restored: number | null = null;
    if (action === "publish") {
      // Only a consistent D1 read can supply the payload. Ignore client product data.
      const data = previewCatalog(await catalogStore(db).list());
      total = data.products.length;
      if (!total) throw new Invalid("Nincs kiadható kész termék.");
      fingerprint = await catalogDigest(data);
      if (fingerprint !== digest) throw new Conflict(stale);
      payload = JSON.stringify(data);
      if (new TextEncoder().encode(payload).length > 1_800_000)
        throw new Invalid("A katalógus túl nagy az egyben tárolt kiadáshoz.");
    } else if (action === "withdraw") {
      if (!head?.digest) throw new Invalid("Nincs aktív kiadás.");
    } else if (action === "restore" && typeof source === "number" && Number.isSafeInteger(source)) {
      const row = await db.prepare(
        "SELECT payload,digest,total FROM catalog_release WHERE revision=? AND payload IS NOT NULL",
      ).bind(source).first<{payload:string;digest:string;total:number}>();
      if (!row) throw new Invalid(invalid);
      payload = row.payload;
      fingerprint = row.digest;
      total = row.total;
      restored = source;
    } else throw new Invalid(invalid);
    if (fingerprint === head?.digest) throw new Invalid("Ez a változat már aktív.");
    // Compare and append in one statement, including concurrent first publications.
    const result = await db.prepare(
      `INSERT INTO catalog_release (revision,created,editor,source,digest,total,payload)
       SELECT ?,?,?,?,?,?,? WHERE COALESCE((SELECT MAX(revision) FROM catalog_release),0)=?`,
    ).bind(Number(revision)+1,new Date().toISOString(),editor,restored,fingerprint,total,payload,Number(revision)).run();
    if (result.meta.changes !== 1) throw new Conflict(stale);
    return history();
  }
  return {history,current,change};
}

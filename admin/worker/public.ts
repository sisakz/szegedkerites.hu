import { Invalid, mediaPath } from "../catalog.ts";
import { Conflict } from "./catalog.ts";

// A newer release automatically closes the public view, even on restore.
const visible = `FROM catalog_release r JOIN catalog_public p ON p.revision=r.revision
  WHERE r.revision=(SELECT MAX(revision) FROM catalog_release) AND r.payload IS NOT NULL`;

export async function sharedRevision(db: D1Database) {
  return db.prepare("SELECT r.revision " + visible).first<number>("revision");
}

export async function setSharing(db: D1Database, input: unknown, editor: string) {
  if (!input || typeof input !== "object") throw new Invalid("Hiányzó kiadás.");
  const {revision,share} = input as Record<string,unknown>;
  if (typeof revision !== "number" || !Number.isSafeInteger(revision) || typeof share !== "boolean")
    throw new Invalid("Hibás megosztási kérés.");
  const result = share
    ? await db.prepare(`INSERT OR REPLACE INTO catalog_public(singleton,revision,editor,created)
        SELECT 1,revision,?,? FROM catalog_release
        WHERE revision=? AND revision=(SELECT MAX(revision) FROM catalog_release)
        AND payload IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM (SELECT value FROM json_each(payload,'$.categories')
            UNION ALL SELECT value FROM json_each(payload,'$.products'))
          WHERE json_extract(value,'$.image') LIKE '/api/catalog/images/%'
          AND NOT EXISTS (SELECT 1 FROM catalog_media m
            WHERE m.id=substr(json_extract(value,'$.image'),length('/api/catalog/images/')+1))
        )`).bind(editor,new Date().toISOString(),revision).run()
    : await db.prepare("DELETE FROM catalog_public WHERE revision=?").bind(revision).run();
  if (!result.meta.changes) throw new Conflict("A kiadás megváltozott vagy hiányzik egy kép. Frissítsd az adatokat.");
  return {revision:await sharedRevision(db)};
}

export function publicPayload(db: D1Database) {
  return db.prepare("SELECT r.payload " + visible).first<string>("payload");
}

export async function publicImage(db: D1Database, id: string) {
  if (!/^[a-f0-9]{64}$/.test(id)) return false;
  return !!await db.prepare(`SELECT 1 ${visible} AND (
    EXISTS (SELECT 1 FROM json_each(r.payload,'$.categories') WHERE json_extract(value,'$.image')=?)
    OR EXISTS (SELECT 1 FROM json_each(r.payload,'$.products') WHERE json_extract(value,'$.image')=?)
  )`).bind(mediaPath+id,mediaPath+id).first();
}

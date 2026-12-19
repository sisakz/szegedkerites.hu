import type { Env } from "./auth.ts";

async function digest(data: ArrayBuffer) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
}

export async function mediaStatus({ DB, CATALOG_MEDIA }: Pick<Env,"DB"|"CATALOG_MEDIA">) {
  const counts = await DB.prepare(`SELECT count(*) total,
    count(CASE WHEN storage='d1' THEN 1 END) pending FROM catalog_media`)
    .first<{total:number;pending:number}>();
  return { enabled: !!CATALOG_MEDIA, ...counts };
}

// One object per authenticated request. A failed transfer can be retried safely.
export async function migrateMedia(env: Pick<Env,"DB"|"CATALOG_MEDIA">) {
  const { DB, CATALOG_MEDIA: bucket } = env;
  if (!bucket) throw new Error("Missing R2 binding");
  const row = await DB.prepare(`SELECT id,mime,bytes FROM catalog_media
    WHERE storage='d1' ORDER BY id LIMIT 1`).first<{id:string;mime:string;bytes:number}>();
  if (!row) return mediaStatus(env);
  const bytes = await DB.prepare("SELECT data FROM catalog_bytes WHERE id=?")
    .bind(row.id).first<number[]>("data");
  if (!bytes || bytes.length !== row.bytes) throw new Error("Missing D1 bytes");
  const data = new Uint8Array(bytes).buffer;
  if (await digest(data) !== row.id) throw new Error("D1 checksum mismatch");
  const key = "images/" + row.id;
  await bucket.put(key, data, {httpMetadata:{contentType:row.mime}, sha256:row.id});
  const stored = await bucket.get(key);
  if (!stored || stored.size !== row.bytes || await digest(await stored.arrayBuffer()) !== row.id)
    throw new Error("R2 checksum mismatch");
  await DB.prepare("UPDATE catalog_media SET storage='r2' WHERE id=? AND storage='d1'")
    .bind(row.id).run();
  return mediaStatus(env);
}

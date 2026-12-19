import { Invalid, mediaPath } from "../catalog.ts";
import type { Env } from "./auth.ts";

type Store = Pick<Env, "DB" | "CATALOG_MEDIA">;
const media = ({id,name}: {id:string;name:string}) => ({id,name,url:mediaPath+id});

export async function listMedia(db: D1Database) {
  const rows = await db.prepare(
    "SELECT id,name FROM catalog_media ORDER BY created DESC,id",
  ).all<{id:string;name:string}>();
  return rows.results.map(media);
}

export async function saveMedia(env: Store, file: File, editor: string) {
  if (!file.size || file.size > 1_500_000)
    throw new Invalid("A tárolt kép legfeljebb 1,5 MB lehet.");
  const data = await file.arrayBuffer();
  const bytes = new Uint8Array(data);
  const start = (...signature: number[]) => signature.every((v,i) => bytes[i] === v);
  const format = start(255,216,255) ? "jpeg"
    : start(137,80,78,71,13,10,26,10) ? "png"
    : start(82,73,70,70) && String.fromCharCode(...bytes.slice(8,12)) === "WEBP" ? "webp" : "";
  if (!format || bytes.length < 24) throw new Invalid("JPEG, PNG vagy WebP kép szükséges.");
  const id = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),
    v => v.toString(16).padStart(2,"0")).join("");
  const db = env.DB;
  const find = () => db.prepare("SELECT id,name FROM catalog_media WHERE id=?")
    .bind(id).first<{id:string;name:string}>();
  const existing = await find();
  if (existing) return media(existing);
  const name = (file.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} _-]/gu,"-").slice(0,90) || "kép") + "." + format;
  const mime = "image/" + format;
  const bucket = env.CATALOG_MEDIA;
  const insert = db.prepare(
    "INSERT OR IGNORE INTO catalog_media(id,name,mime,bytes,storage,created,editor) VALUES(?,?,?,?,?,?,?)",
  ).bind(id,name,mime,file.size,bucket ? "r2":"d1",new Date().toISOString(),editor);
  if (bucket) {
    await bucket.put("images/"+id,data,{httpMetadata:{contentType:mime}});
    await insert.run();
  } else {
    await db.batch([insert, db.prepare("INSERT OR IGNORE INTO catalog_bytes(id,data) VALUES(?,?)").bind(id,data)]);
  }
  return media((await find())!);
}

export async function readMedia(env: Store, id: string) {
  const row = await env.DB.prepare(
    "SELECT storage,mime FROM catalog_media WHERE id=?",
  ).bind(id).first<{storage:string;mime:string}>();
  if (!row) return new Response(null,{status:404});
  const headers = {"Content-Type":row.mime, "X-Content-Type-Options":"nosniff",
    "Cache-Control":"private, no-store","Content-Security-Policy":"default-src 'none'; sandbox"};
  if (row.storage === "r2") {
    const obj = await env.CATALOG_MEDIA?.get("images/"+id);
    if (!obj) throw new Error("Missing R2 object");
    return new Response(obj.body,{headers});
  }
  const data = await env.DB.prepare("SELECT data FROM catalog_bytes WHERE id=?").bind(id)
    .first<number[]>("data");
  if (!data) throw new Error("Missing D1 image");
  return new Response(new Uint8Array(data),{headers});
}

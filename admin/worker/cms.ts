import { parseFields, type Row } from "../shared.ts";
import { listMedia } from "./media.ts";

export class CmsError extends Error {
  status: 400 | 409;
  constructor(status: 400 | 409, message: string) {
    super(message);
    this.status = status;
  }
}
export function conflict(): never {
  throw new CmsError(409, "A rekord megváltozott. Frissítsd a listát.");
}
export function invalid(): never {
  throw new CmsError(400, "Ellenőrizd az adatokat és a kiválasztott képet.");
}
export type RecordData = {id:string; version:string; working:string; published:string|null};
export const status = (r:RecordData) => r.published === null ? "draft" :
  r.published === r.working ? "published" : "updated";

export async function catalog(db:D1Database) {
  const [records,brands,types,images] = await Promise.all([
    db.prepare("SELECT * FROM site_record WHERE kind='reference' ORDER BY rowid").all<RecordData>(),
    db.prepare("SELECT id,name FROM site_brand ORDER BY name").all<{id:string;name:string}>(),
    db.prepare("SELECT name FROM site_type").all<{name:string}>(), listMedia(db),
  ]);
  const rows:Row[]=records.results.map(r=>({...JSON.parse(r.working),id:r.id,
    version:r.version,revision:0,published:r.published!==null,cmsStatus:status(r)}));
  return {rows,brands:brands.results,types:types.results.map(t=>t.name),images,draftMode:true};
}

export async function change(db:D1Database, action:string, row:Row) {
  if(typeof row.id!=="string" || !/^[\w-]{1,80}$/.test(row.id)) invalid();
  const version=crypto.randomUUID();
  const where=" WHERE kind='reference' AND id=? AND version=? AND COALESCE((SELECT revision FROM reference_draft WHERE id=site_record.id),0)=?";
  let stmt:D1PreparedStatement;
  if(action==="save"){
    const fields=parseFields(row);
    if(!fields) invalid();
    const info=await catalog(db);
    if(((fields.brand || row.brandId) && !info.brands.some(b=>b.id===row.brandId && b.name===fields.brand)) ||
      (fields.image && !info.images.some(i=>i.url===fields.image)) ||
      (fields.fenceType && !info.types.includes(fields.fenceType))) invalid();
    const working=JSON.stringify({...fields,brandId:row.brandId??""});
    if(!row.version){
      if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.id)) invalid();
      stmt=db.prepare("INSERT OR IGNORE INTO site_record(id,kind,working,version) SELECT ?,'reference',?,? WHERE COALESCE((SELECT revision FROM reference_draft WHERE id=?),0)=?")
        .bind(row.id,working,version,row.id,row.revision);
    }else stmt=db.prepare("UPDATE site_record SET working=?,version=?"+where)
      .bind(working,version,row.id,row.version,row.revision);
  }else{
    if(!row.version || row.revision) conflict();
    if(action==="delete") stmt=db.prepare("DELETE FROM site_record"+where).bind(row.id,row.version,0);
    else if(action==="publish"||action==="unpublish")
      stmt=db.prepare("UPDATE site_record SET published="+(action==="publish"?"working":"NULL")+",version=?"+where)
        .bind(version,row.id,row.version,0);
    else invalid();
  }
  if(!(await stmt.run()).meta.changes) conflict();
  return {id:row.id,version};
}

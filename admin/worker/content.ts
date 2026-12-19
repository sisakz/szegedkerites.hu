import { conflict, invalid, status, type RecordData } from "./cms.ts";
import { fromDato,toDato,type Block } from "../content.ts";
import type { Env } from "./auth.ts";

type Store=Pick<Env,"DB">;
export async function blocks({DB:db}:Store){
  const records=await db.prepare(`SELECT r.*,d.content,d.revision FROM site_record r
    LEFT JOIN content_draft d ON d.id=r.id WHERE kind='block' ORDER BY r.rowid`)
    .all<RecordData & {content:string|null;revision:number|null}>();
  return {draftMode:true,rows:records.results.map(r=>({
    ...JSON.parse(r.working),version:r.version,...JSON.parse(r.content??"{}"),
    id:r.id,status:status(r),revision:r.revision??0,
  }))};
}

export async function modify({DB:db}:Store,id:string,action:string,b:Block,editor:string){
  if(!b || id!==b.id || !/^[\w-]{1,80}$/.test(id) || !Number.isSafeInteger(b.revision) || b.revision<0) invalid();
  const discard=db.prepare("DELETE FROM content_draft WHERE id=? AND revision=?").bind(id,b.revision);
  if(action==="discard"){
    if(!(await discard.run()).meta.changes) conflict();
    return {ok:true};
  }
  const r=await db.prepare("SELECT * FROM site_record WHERE kind='block' AND id=?").bind(id).first<RecordData>();
  if(!r || r.version!==b.version || status(r)!==b.status) conflict();
  const where=" WHERE id=? AND version=? AND COALESCE((SELECT revision FROM content_draft WHERE id=site_record.id),0)=?";
  const version=crypto.randomUUID();
  if(action==="unpublish" && !b.revision){
    if(!(await db.prepare("UPDATE site_record SET published=NULL,version=?"+where)
      .bind(version,id,b.version,0).run()).meta.changes) conflict();
    return {ok:true};
  }
  const {title,subtitle,caption,imageId}=b;
  if(![title,subtitle,caption,imageId].every(v=>typeof v==="string" && v.length<=1000)) invalid();
  if(imageId && !await db.prepare("SELECT 1 FROM catalog_media WHERE id=?").bind(imageId).first()) invalid();
  let content;
  try { content=fromDato(toDato(b.content)); } catch { invalid(); }
  const fields={title,subtitle,caption,imageId,content};
  if(action==="draft"){
    const json=JSON.stringify({...fields,version:b.version});
    const stmt=b.revision ? db.prepare(`UPDATE content_draft SET content=?,editor=?,revision=revision+1
      WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM site_record WHERE id=? AND version=?)`)
      .bind(json,editor,id,b.revision,id,b.version):
      db.prepare("INSERT OR IGNORE INTO content_draft SELECT id,?,1,? FROM site_record WHERE id=? AND version=?")
        .bind(json,editor,id,b.version);
    if(!(await stmt.run()).meta.changes) conflict();
    return {ok:true};
  }
  if(action!=="publish" && action!=="save") invalid();
  const json=JSON.stringify({name:JSON.parse(r.working).name,...fields});
  const update=db.prepare("UPDATE site_record SET working=?,version=?"+(action==="publish"?",published=?":"")+where)
    .bind(json,version,...(action==="publish"?[json]:[]),id,b.version,b.revision);
  const cleanup=db.prepare(`DELETE FROM content_draft WHERE id=? AND revision=?
    AND EXISTS(SELECT 1 FROM site_record WHERE id=? AND version=?)`).bind(id,b.revision,id,version);
  if(!(await db.batch([update,cleanup]))[0].meta.changes) conflict();
  return {ok:true};
}

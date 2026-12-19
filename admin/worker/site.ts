import { mediaPath } from "../catalog.ts";
import { toDato,type Block } from "../content.ts";
import type { Row } from "../shared.ts";

export async function siteImage(db:D1Database,id:string){
  return /^[a-f0-9]{64}$/.test(id) && !!await db.prepare(`SELECT 1 FROM site_record
    WHERE published IS NOT NULL AND ((kind='block' AND json_extract(published,'$.imageId')=?)
    OR (kind='reference' AND json_extract(published,'$.image')=?)) LIMIT 1`)
    .bind(id,mediaPath+id).first();
}

export async function siteSnapshot({DB}:{DB:D1Database}){
  const {results}=await DB.prepare("SELECT kind,published FROM site_record WHERE published IS NOT NULL ORDER BY position,rowid DESC")
    .all<{kind:string;published:string}>();
  const blocks=[],references=[];
  for(const record of results){
    if(record.kind==="block"){
      const b:Block=JSON.parse(record.published);
      blocks.push({name:b.name,title:b.title,subtitle:b.subtitle,content:toDato(b.content),
        image:b.imageId?mediaPath+b.imageId:""});
    }else{
      const r:Row=JSON.parse(record.published);
      if(r.image) references.push({name:r.title,date:r.date.slice(0,4),brand:r.brand,
        fenceType:r.fenceType,image:r.image});
    }
  }
  return Response.json({blocks,references},{headers:{"Cache-Control":"no-store"}});
}

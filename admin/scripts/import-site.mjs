// Offline, read-only DEV export. Run with node --env-file=.dev.vars scripts/import-site.mjs
import {buildClient} from '@datocms/cma-client';
import {fromDato} from '../content.ts';
import {createHash} from 'node:crypto';
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const client=buildClient({apiToken:process.env.DATO_WRITE_TOKEN,environment:'main'});
assert.equal((await client.site.find()).id,'240505');
const dir='.wrangler/site-source/';
mkdirSync(dir,{recursive:true});
const rows=async type=>{
 const out=[];
 for await(const item of client.items.listPagedIterator({filter:{type},version:'current'},{perPage:100})) out.push(item);
 return out;
};
const brands=await rows('brand'),blocks=await rows('static_content'),refs=await rows('reference');
const types=(await client.fields.list('reference')).find(f=>f.api_key==='fence_type').validators.enum.values;
console.log(brands.length,blocks.length,refs.length,[...new Set([...blocks,...refs].map(i=>i.meta.status))]);
assert.ok(brands.length && blocks.length && refs.length);
const assets=[];
for await(const a of client.uploads.listPagedIterator({},{perPage:100})) if(a.is_image) assets.push(a);
writeFileSync(dir+'source.json',JSON.stringify({brands,blocks,refs,types,assets}));
const sql=[],media=new Map(),seen=new Set();
const q=x=>x==null?'NULL':"'"+String(x).replaceAll("'","''")+"'";
const add=(table,...values)=>sql.push('INSERT INTO '+table+' VALUES('+values.map(q).join(',')+');');
const hash=(b,alg='sha256')=>createHash(alg).update(b).digest('hex');
async function load(url,path){
 if(existsSync(path))return readFileSync(path);
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(60000)});
 assert.equal(r.status,200);
 const b=Buffer.from(await r.arrayBuffer());
 writeFileSync(path,b);return b;
}
for(let i=0;i<assets.length;i+=4)await Promise.all(assets.slice(i,i+4).map(async a=>{
 assert.ok(a.url.startsWith('https://www.datocms-assets.com/240505/'));
 assert.match(a.id,/^[\w-]+$/);
 const original=await load(a.url,dir+a.id+'.'+a.format);
 assert.equal(original.length,a.size);
 if(a.md5)assert.equal(hash(original,'md5'),a.md5);
 const b=await load(a.url+'?fm=webp&w=2200&h=2200&fit=max&q=87',dir+a.id+'.optimized.webp');
 assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<1500000);
 const id=hash(b);media.set(a.id,id);
 if(seen.has(id))return;seen.add(id);
 add('catalog_media',id,a.filename.replace(/\.[^.]*$/,'.webp'),'image/webp',b.length,'d1',a.created_at,'import');
 sql.push("INSERT INTO catalog_bytes VALUES('"+id+"',X'');");
 for(let j=0;j<b.length;j+=40000)sql.push("UPDATE catalog_bytes SET data=CAST(data || X'"+b.subarray(j,j+40000).toString('hex')+"' AS BLOB) WHERE id='"+id+"';");
}));
for(const b of brands)add('site_brand',b.id,b.name);
for(const t of types)add('site_type',t);
function map(item,kind){
 const imageId=media.get(item.image?.upload_id)??'';
 assert.ok(!item.image||imageId);
 const common={name:item.name??'',title:item.title??''};
 return JSON.stringify(kind==='block'?{...common,imageId,subtitle:item.subtitle??'',caption:item.caption??'',content:fromDato(item.content)}:
 {...common,date:item.date??'',brandId:item.brand??'',brand:brands.find(b=>b.id===item.brand)?.name??'',fenceType:item.fence_type??'',image:imageId?'/api/catalog/images/'+imageId:''});
}
for(const [kind,list] of [['block',blocks],['reference',refs]])for(const item of list){
 const working=map(item,kind);
 assert.ok(['published','draft','updated'].includes(item.meta.status));
 const pub=item.meta.status==='draft'?null:item.meta.status==='published'?working:map(await client.items.find(item.id,{version:'published'}),kind);
 add('site_record(id,kind,version,working,published)',item.id,kind,item.meta.current_version,working,pub);
}
writeFileSync('.wrangler/import-site.sql',sql.join('\n'));
console.log('Unique images',seen.size,'SQL MB',sql.join('').length/1e6);

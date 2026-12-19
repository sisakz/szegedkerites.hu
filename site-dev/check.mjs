import assert from "node:assert/strict";
import {readFile,readdir} from "node:fs/promises";

const origin="https://dev.szegedkerites.hu";
const dist=new URL("../.wrangler/site-dev/",import.meta.url);
const files=await readdir(new URL("assets/",dist));
for (const name of files.filter(n=>n.endsWith(".js"))) {
  const text=await readFile(new URL("assets/"+name,dist),"utf8");
  assert.ok(!/graphql\.datocms\.com|contact-form\.tetragon\.hu|Bearer |G-BGJVG7H0DW|\/api\/admin\//.test(text),name);
}
assert.ok(!(await readdir(dist)).includes("CNAME"));
if (process.argv.includes("--online")) {
  const get=path=>fetch(origin+path,{redirect:"error",signal:AbortSignal.timeout(15000)});
  for (const path of ["/","/kapcsolat","/katalogus/"]) {
    const r=await get(path);
    assert.equal(r.status,200,path);
    assert.match(r.headers.get("x-robots-tag")??"",/noindex/);
    const file=path==="/katalogus/"?"katalogus/index.html":"index.html";
    assert.equal(await r.text(),await readFile(new URL(file,dist),"utf8"),path);
  }
  for (const path of ["/api/admin/session","/api/admin/catalog","/api/auth/sign-in/social"])
    assert.equal((await get(path)).status,404,path);
  const site=await get("/api/site/current");
  assert.equal(site.status,200);
  const {blocks,references}=await site.json();
  assert.ok(Array.isArray(blocks)&&Array.isArray(references));
  assert.match(site.headers.get("cache-control")??"",/no-store/);
  for(const image of new Set([...blocks,...references].map(r=>r.image).filter(Boolean))){
    assert.match(image,/^\/api\/catalog\/images\/[a-f0-9]{64}$/);
    const response=await get(image);
    assert.equal(response.status,200);
    const hash=await crypto.subtle.digest("SHA-256",await response.arrayBuffer());
    assert.equal(Buffer.from(hash).toString("hex"),image.split("/").pop());
  }
  console.log("Published blocks / references",blocks.length,references.length);
  const catalog=await get("/api/catalog/current");
  if(catalog.status===404) assert.deepEqual(await catalog.json(),{error:"unpublished"});
  else {
    assert.equal(catalog.status,200);
    assert.doesNotMatch(await catalog.text(),/"(price|editor|revision|updated|state)"\s*:/);
  }
}
console.log("DEV checks OK");

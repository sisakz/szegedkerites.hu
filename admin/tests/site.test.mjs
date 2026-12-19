import test from "node:test";
import assert from "node:assert/strict";
import pages from "../../site-dev/_worker.js";

test("DEV website allows only public reads without credentials or URL parameters", async () => {
  const origin = "https://dev.szegedkerites.hu";
  const env = { BACKEND:{ fetch:r=>r }, ASSETS:{ fetch:()=>"static" } };
  const call = (path,method="GET") => pages.fetch(new Request(origin+path,{
    method,headers:{cookie:"test",authorization:"test"},
  }),env);
  for (const path of ["/api/admin/catalog","/api/auth/sign-in/social","/api/catalog/images/invalid"])
    assert.equal((await call(path)).status,404);
  assert.equal((await call("/api/site/current","POST")).status,405);
  for (const path of ["/api/site/current","/api/catalog/current","/api/catalog/images/"+"a".repeat(64)]) {
    const request = await call(path+"?preview=true");
    assert.equal(request.url,"https://szegedkerites-admin-dev.szegedkerites.workers.dev"+path);
    assert.equal(request.headers.has("cookie"),false);
    assert.equal(request.headers.has("authorization"),false);
  }
});

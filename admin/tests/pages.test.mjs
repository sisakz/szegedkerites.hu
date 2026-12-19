import test from "node:test";
import assert from "node:assert/strict";
import pages from "../pages/_worker.js";

test("Pages forwards only canonical API calls and isolates previews", async () => {
  const base = "https://admin-dev.szegedkerites.hu";
  const env = {
    BACKEND: { fetch: req => req },
    ASSETS: { fetch: () => "static" },
  };
  const req = new Request(base + "/api/admin/session", {headers:{origin:base}});
  assert.equal(await pages.fetch(req,env),req);
  assert.equal(await pages.fetch(new Request(base+"/katalogus/"),env),"static");
  const alias = "https://szegedkerites-admin-dev.pages.dev";
  const redirect = await pages.fetch(new Request(alias+"/katalogus/"),env);
  assert.equal(redirect.headers.get("location"),base+"/katalogus/");
  for (const host of [alias,"https://preview.szegedkerites-admin-dev.pages.dev"]) {
    const result = await pages.fetch(new Request(host+"/api/admin/session"),env);
    assert.equal(result.status,404);
  }
});

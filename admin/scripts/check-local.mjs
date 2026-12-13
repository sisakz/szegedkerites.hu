import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
const origin = "http://127.0.0.1:8787";
async function check(path, type, file) {
  const res = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 200, path + " – indítsd újra a helyi Wranglert.");
  assert.match(res.headers.get("content-type") ?? "", type);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.ok(
    bytes.equals(await readFile(file)),
    path + " – elavult helyi fájl!",
  );
  console.log("OK", path);
}
await check("/", /text\/html/, "dist/index.html");
for (const name of await readdir("dist/assets")) {
  if (/\.(css|js)$/.test(name))
    await check(
      "/assets/" + name,
      name.endsWith(".css") ? /text\/css/ : /javascript/,
      "dist/assets/" + name,
    );
}
for (const resource of ["session", "catalog", "references", "content"]) {
  const res = await fetch(origin + "/api/admin/" + resource, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 401, resource);
  console.log("401", resource);
}

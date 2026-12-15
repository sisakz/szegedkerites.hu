import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
const remote = process.argv[2] === "--dev";
const origin = remote
  ? "https://szegedkerites-admin-dev.szegedkerites.workers.dev"
  : "http://127.0.0.1:8787";
const dist = remote ? ".wrangler/dist-dev" : "dist";
async function check(path, type, file) {
  const res = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 200, origin + path);
  assert.match(res.headers.get("content-type") ?? "", type);
  const bytes = Buffer.from(await res.arrayBuffer());
  assert.ok(
    bytes.equals(await readFile(file)),
    path + " – a kiszolgált fájl eltér a buildtől.",
  );
  console.log("OK", path);
}
await check("/", /text\/html/, dist + "/index.html");
for (const name of await readdir(dist + "/assets")) {
  if (/\.(css|js)$/.test(name))
    await check(
      "/assets/" + name,
      name.endsWith(".css") ? /text\/css/ : /javascript/,
      dist + "/assets/" + name,
    );
}
for (const resource of ["session", "catalog", "references", "content", "releases", "releases/current"]) {
  const res = await fetch(origin + "/api/admin/" + resource, {
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 401, resource);
  assert.match(res.headers.get("cache-control") ?? "", /no-store/, resource);
  console.log("401", resource);
}

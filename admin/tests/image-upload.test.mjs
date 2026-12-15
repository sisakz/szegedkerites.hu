import assert from "node:assert/strict";
import test from "node:test";
import { upload } from "../worker/cms.ts";

test("invalid images never reach the CMS", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", () => {
    throw new Error("Unexpected request");
  });
  for (const file of [
    new File([], "empty.png"),
    new File(["not an image"], "fake.jpg", { type: "image/jpeg" }),
    new File([new Uint8Array(8 * 1024 * 1024 + 1)], "large.webp"),
  ]) {
    await assert.rejects(upload("test", file), { status: 400 });
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("PNG upload preserves bytes, uses signed headers and returns the registered asset", async (t) => {
  const bytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  const calls = [];
  const path = "/240505/image.png";
  const url = "https://www.datocms-assets.com" + path;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const target = new URL(input.url ?? input);
    calls.push(target.pathname);
    const reply = (type, id, attributes) =>
      Response.json({ data: { type, id, attributes } });
    switch (target.pathname) {
      case "/site":
        return reply("site", "240505", {});
      case "/upload-requests":
        assert.equal(JSON.parse(init.body).data.attributes.filename, "image.png");
        return reply("upload_request", path, {
          url: "https://storage.invalid" + path,
          request_headers: { "x-test": "signed" },
        });
      case path:
        assert.equal(init.method, "PUT");
        assert.deepEqual(init.headers, { "x-test": "signed" });
        assert.deepEqual(Buffer.from(init.body), bytes);
        return new Response(null, { status: 200 });
      case "/uploads":
        assert.equal(JSON.parse(init.body).data.attributes.path, path);
        return reply("upload", "fixture", { url, filename: "image.png" });
      default:
        assert.fail(target.pathname);
    }
  });
  const result = await upload("test", new File([bytes], "image.jpg"));
  assert.deepEqual(result, { id: "fixture", url, name: "image.png" });
  assert.deepEqual(calls, ["/site", "/upload-requests", path, "/uploads"]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { toDato, fromDato } from "../content.ts";
import { upload } from "../worker/cms.ts";
import { modify } from "../worker/content.ts";

test("DAST round trip preserves emphasis, list structure and blank lines", () => {
  const paragraph = (value, marks) => ({
    type: "paragraph",
    children: [{ type: "span", value, ...(marks ? { marks } : {}) }],
  });
  const original = {
    schema: "dast",
    document: {
      type: "root",
      children: [
        paragraph("Kiemelt", ["highlight"]),
        paragraph(""),
        {
          type: "list",
          style: "bulleted",
          children: [
            { type: "listItem", children: [paragraph("Kerítés", ["strong"])] },
          ],
        },
      ],
    },
  };
  assert.deepEqual(toDato(fromDato(original)), original);
  assert.throws(() =>
    fromDato({
      schema: "dast",
      document: { type: "root", children: [paragraph("A", ["unsupported"])] },
    }),
  );
  assert.throws(() => toDato({ type: "doc", content: [{ type: "image" }] }));
});

test("image PUT uses Worker-compatible manual redirects and refuses redirection", async (t) => {
  let attempted = false;
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input.url ?? input);
    if (url.pathname === "/site")
      return Response.json({
        data: { id: "240505", type: "site", attributes: {} },
      });
    if (url.hostname === "example.invalid") {
      attempted = true;
      assert.equal(init.redirect, "manual");
      assert.equal(init.method, "PUT");
      return Response.redirect("https://other.invalid", 302);
    }
    return Response.json({
      data: {
        type: "upload_request",
        id: "a.jpg",
        attributes: {
          url: "https://example.invalid/a.jpg",
          request_headers: {},
        },
      },
    });
  });
  await assert.rejects(
    upload("test", new File([new Uint8Array([255, 216, 255])], "a.jpg")),
    { status: 400 },
  );
  assert.ok(attempted);
});

test("static content mutations refuse production", async (t) => {
  t.mock.method(globalThis, "fetch", async (input, init) => {
    assert.equal(new URL(input.url ?? input).pathname, "/site");
    assert.equal(init?.method ?? input.method ?? "GET", "GET");
    return Response.json({
      data: { id: "146857", type: "site", attributes: {} },
    });
  });
  await assert.rejects(
    modify(
      { DATO_WRITE_TOKEN: "test" },
      "a",
      "publish",
      { id: "a", revision: 0 },
      "test",
    ),
    { status: 403 },
  );
});

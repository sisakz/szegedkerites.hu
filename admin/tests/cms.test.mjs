import test from "node:test";
import assert from "node:assert/strict";
import { change, upload } from "../worker/cms.ts";

const record = { id: "example", version: "one" };
function mock(t, project, model = "bGKP29G_SHSwol_otkb4mQ") {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const path = new URL(input.url ?? input).pathname;
    calls.push([init?.method ?? input.method ?? "GET", path]);
    const data =
      path === "/site"
        ? { id: project, type: "site", attributes: {} }
        : path === "/item-types/reference"
          ? {
              id: model,
              type: "item_type",
              attributes: { draft_mode_active: true },
            }
          : {
              id: record.id,
              type: "item",
              attributes: {},
              meta: { current_version: "one", status: "published" },
              relationships: {
                item_type: { data: { type: "item_type", id: model } },
              },
            };
    return Response.json({ data });
  });
  return calls;
}
test("wrong project blocks changes and upload before any write", async (t) => {
  const calls = mock(t, "146857");
  for (const action of ["save", "delete", "publish", "unpublish"]) {
    await assert.rejects(change("test", "test", action, record), {
      status: 403,
    });
  }
  await assert.rejects(
    upload("test", new File([new Uint8Array([255, 216, 255])], "test.jpg")),
    { status: 403 },
  );
  assert.equal(calls.length, 5);
  assert.ok(
    calls.every(([method, path]) => method === "GET" && path === "/site"),
  );
});
test("stale versions cannot delete or publish", async (t) => {
  const calls = mock(t, "240505");
  for (const action of ["delete", "publish", "unpublish", "save"]) {
    await assert.rejects(
      change("test", "test", action, { ...record, version: "old" }),
      { status: 409 },
    );
  }
  assert.ok(calls.every(([method]) => method === "GET"));
});
test("draft mode invokes the publication endpoints", async (t) => {
  const calls = mock(t, "240505");
  for (const action of ["publish", "unpublish"]) {
    await change("test", "test", action, record);
    assert.deepEqual(calls.at(-1), ["PUT", "/items/example/" + action]);
  }
});

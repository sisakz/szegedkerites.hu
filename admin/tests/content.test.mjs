import test from "node:test";
import assert from "node:assert/strict";
import { toDato, fromDato } from "../content.ts";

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

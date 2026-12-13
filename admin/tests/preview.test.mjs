import test from "node:test";
import assert from "node:assert/strict";
import { previewCatalog } from "../preview.ts";
import { blankProduct } from "../catalog.ts";

test("catalog preview excludes draft, archived, internal and partner fields recursively", () => {
  const p = blankProduct("panel");
  p.state = "ready";
  p.variants[0].sku = "002";
  p.variants[0].price = 32760;
  p.variants[0].cost = "PRIVATE";
  p.documents.push({
    name: "Adatlap",
    url: "https://example.com/doc",
    note: "PRIVATE",
  });
  const result = previewCatalog({
    categories: [{ id: "panel", editor: "PRIVATE" }],
    products: [p, { ...p, state: "draft" }, { ...p, state: "archived" }],
  });
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].variants[0].sku, "002");
  assert.doesNotMatch(
    JSON.stringify(result),
    /PRIVATE|price|32760|revision|updated/,
  );
});

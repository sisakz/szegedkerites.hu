import test from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/csv.ts";
const catalog = {
  categories: [
    { name: "Kerítések", id: "a" },
    { name: "Panelek", parent: "a", id: "b" },
  ],
  products: [],
};
const header =
  "\ufeffKategória;Termék;Egység;Leírás;Cikkszám;Méret;Szín;Jellemző;Nettó Ft\r\n";
const row =
  'Kerítések / Panelek;Tábla;db;"Két; sor\nleírás";00042;2 × 1 m;Zöld;;0';
test("CSV groups variants, preserves leading zeros, quoted lines, missing price and zero", () => {
  const items = parse(
    header + row + "\r\n" + row.replace("00042", "43").slice(0, -1),
    catalog,
  );
  assert.equal(items.length, 1);
  assert.equal(items[0].category, "b");
  assert.equal(items[0].state, "draft");
  assert.deepEqual(
    items[0].variants.map((v) => [v.sku, v.price]),
    [
      ["00042", 0],
      ["43", null],
    ],
  );
});
test("CSV rejects partial imports, category mistakes, duplicate products and conflicting variant data", () => {
  const read = (text) => parse(header + text, catalog);
  assert.throws(() => read(row + "\n" + row), /3. sor/);
  assert.throws(() => read(row.replace("Panelek", "X")), /kategória/);
  assert.throws(
    () => read(row + "\n" + row.replace("00042", "44").replace("db", "kg")),
    /egyezzen/,
  );
  assert.throws(() => read(row + " Ft"), /számjegy/);
  assert.throws(() => read(""), /1–10/);
  assert.throws(
    () =>
      parse(header + row.replace("00042", "Q"), {
        ...catalog,
        products: read(row),
      }),
    /létezik/,
  );
  assert.throws(
    () =>
      read(
        Array.from({ length: 11 }, (_, i) =>
          row.replace("00042", String(i)).replace("Tábla", "Tábla " + i),
        ).join("\n"),
      ),
    /1–10/,
  );
});

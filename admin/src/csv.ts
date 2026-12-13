import Papa from "papaparse";
import {
  blankProduct,
  categoryName,
  normalized,
  productInput,
  type Catalog,
  type Product,
} from "../catalog.ts";
const columns = [
  "Kategória",
  "Termék",
  "Egység",
  "Leírás",
  "Cikkszám",
  "Méret",
  "Szín",
  "Jellemző",
  "Nettó Ft",
];
export function download(data: Catalog, rows: Product[]) {
  const csv = Papa.unparse(
    [
      columns,
      ...rows.flatMap((p) =>
        p.variants.map((v) => [
          categoryName(data.categories, p.category),
          p.name,
          p.unit,
          p.description,
          v.sku,
          v.size,
          v.color,
          v.detail,
          "",
        ]),
      ),
    ],
    { delimiter: ";", escapeFormulae: /^\s*[=+@-]|^[\t\r]/ },
  );
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }),
  );
  link.download = rows.length ? "termeklista.csv" : "termeksablon.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export function parse(text: string, data: Catalog) {
  const { data: lines, errors } = Papa.parse<string[]>(
    text.replace(/\r\n?/g, "\n"),
    { skipEmptyLines: "greedy", delimiter: ";" },
  );
  if (errors.length || lines.shift()?.join(";") !== columns.join(";"))
    throw Error("Használd a sablon fejlécét és pontosvesszős UTF-8 CSV-t.");
  const group = new Map<string, Product>();
  const used = new Set(
    data.products.flatMap((p) => p.variants.map((v) => normalized(v.sku))),
  );
  lines.forEach((row, i) => {
    const fail = (msg: string) => Error(i + 2 + ". sor – " + msg);
    if (row.length !== columns.length)
      throw fail("A sor pontosan 9 mezőt tartalmazzon.");
    const [path, name, unit, description, sku, size, color, detail, price] =
      row.map((x) => x.trim());
    const found = data.categories.filter(
      (c) =>
        normalized(categoryName(data.categories, c.id)) === normalized(path),
    );
    if (found.length !== 1)
      throw fail("Ismeretlen vagy többértelmű kategóriaútvonal: " + path);
    const category = found[0].id,
      key = category + "|" + normalized(name);
    if (used.has(normalized(sku))) throw fail("Foglalt cikkszám: " + sku);
    if (!/^\d*$/.test(price))
      throw fail("Az ár csak számjegyeket tartalmazhat.");
    if (
      data.products.some(
        (p) =>
          p.category === category && normalized(p.name) === normalized(name),
      )
    )
      throw fail("Már létezik ilyen termék.");
    used.add(normalized(sku));
    const p = group.get(key) ?? {
      ...blankProduct(category),
      name,
      unit,
      description,
      variants: [],
    };
    if (unit !== p.unit || description !== p.description)
      throw fail("A változatok leírása és egysége egyezzen.");
    p.variants.push({
      sku,
      size,
      color,
      detail,
      price: price ? Number(price) : null,
    });
    try {
      group.set(key, productInput(p));
    } catch (e) {
      throw fail((e as Error).message);
    }
  });
  if (!group.size || group.size > 10)
    throw Error("Egyszerre 1–10 terméket tölts fel.");
  return [...group.values()];
}

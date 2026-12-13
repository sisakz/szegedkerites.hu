import test from "node:test";
import assert from "node:assert/strict";
import { getPlatformProxy } from "wrangler";
import { readFileSync } from "node:fs";
import { catalogStore } from "../worker/catalog.ts";
import { blankProduct, productInput, categoryInput } from "../catalog.ts";
function product(sku) {
  const p = blankProduct("panel");
  p.name = "Árvíztűrő kerítés";
  p.variants[0].sku = sku;
  return p;
}
test("product validation keeps private prices separate from user-facing text", () => {
  const p = product("FK-01");
  assert.equal(productInput(p).variants[0].price, null);
  p.variants.push({ ...p.variants[0], sku: " fk-01 " });
  assert.throws(() => productInput(p), /Ismétlődő/);
  p.variants.pop();
  p.variants[0].price = -1;
  assert.throws(() => productInput(p), /forint/);
  p.variants[0].price = 0;
  p.documents = [{ name: "PDF", url: "javascript:alert(1)" }];
  assert.throws(() => productInput(p), /HTTPS/);
  p.documents = [];
  p.state = "ready";
  assert.throws(() => productInput(p), /Kész/);
  p.description = "Leírás";
  p.image = "https://www.datocms-assets.com/240505/a.jpg";
  assert.equal(productInput(p).state, "ready");
  assert.throws(
    () => categoryInput({ id: "a", parent: "a", icon: "box", position: 2 }),
    /saját/,
  );
});
test("isolated D1 catalog: hierarchy, atomic stock codes, stale revisions, history, archive", async (t) => {
  const proxy = await getPlatformProxy({ persist: false });
  t.after(() => proxy.dispose());
  const db = proxy.env.DB;
  for (const part of readFileSync("migrations/0003_catalog.sql", "utf8").split(
    ";",
  ))
    if (part.trim()) await db.prepare(part).run();
  const store = catalogStore(db);
  const cat = {
    id: "new",
    name: "Kerti tároló",
    parent: "garden",
    position: 12,
    revision: 0,
    icon: "house",
    image: "",
  };
  await store.category(cat);
  await assert.rejects(
    store.category({ ...cat, id: "sub", parent: "new" }),
    /harmadik/,
  );
  await assert.rejects(
    store.category({ ...cat, id: "other", name: " KERTI TÁROLÓ " }),
    /ilyen/,
  );
  const initial = await store.list();
  await assert.rejects(
    store.category({
      ...initial.categories.find((i) => i.id === "fence"),
      parent: "garden",
    }),
    /harmadik/,
  );
  await store.removeCategory({ ...cat, revision: 1 });
  const a = product("A-01"),
    b = product("B-02");
  b.variants[0].price = 1500;
  await store.save([a, b], "tester");
  const rows = (await store.list()).products;
  const first = rows.find((p) => p.id === a.id),
    second = rows.find((p) => p.id === b.id);
  assert.equal(second.variants[0].price, 1500);
  await assert.rejects(
    store.removeCategory(initial.categories.find((i) => i.id === "panel")),
    /üres/,
  );
  await assert.rejects(
    store.save([{ ...first, name: "Rollback" }, product("b-02")], "tester"),
    /cikkszám/,
  );
  assert.equal((await store.history(a.id)).length, 1);
  await store.save([{ ...second, state: "archived" }], "tester");
  await assert.rejects(
    store.save([{ ...first, name: "Rollback" }, second], "tester"),
    /változott/,
  );
  assert.equal((await store.history(a.id)).length, 1);
  const history = await store.history(b.id);
  assert.equal(history[0].snapshot.state, "archived");
  assert.equal(history[1].snapshot.state, "draft");
  assert.equal((await store.list()).products.length, 2);
});

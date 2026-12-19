import MoveHandle from "./MoveHandle";
import Releases from "./Releases";
import { adminImage } from "../catalog";
import { previewCatalog, type PreviewItem } from "../preview";
import { useState } from "react";
import {
  Fence,
  Trees,
  Grid3X3,
  Grid2X2,
  Layers,
  AlignJustify,
  House,
  Box,
  DoorOpen,
  Wrench,
  Plus,
  Pencil,
  Copy,
  Trash2,
  ChevronRight,
  History,
} from "lucide-react";
import {
  type Category,
  type Product,
  type Catalog,
  type Snapshot,
  icons,
  states,
  units,
  blankProduct,
  blankVariant,
  categoryName,
  searchKey,
  productInput,
  money,
} from "../catalog";
import {
  Picture,
  Badge,
  Notice,
  Dialog,
  SearchBox,
  Empty,
  type Library,
} from "./common";
import { ask, api, useDirty, discard } from "./dialogs";
import { parse, download } from "./csv";

const symbols = {
  fence: Fence,
  tree: Trees,
  grid: Grid3X3,
  mesh: Grid2X2,
  layers: Layers,
  slats: AlignJustify,
  house: House,
  box: Box,
  gate: DoorOpen,
  tools: Wrench,
};
const names = [
  "Kerítés",
  "Kert",
  "Panel",
  "Háló",
  "Rétegek",
  "Lamella",
  "Ház",
  "Doboz",
  "Kapu",
  "Szerszám",
];
const fresh = (parent: string | null = null): Category => ({
  id: crypto.randomUUID(),
  parent,
  name: "",
  icon: "fence",
  image: "",
  position: 100,
  revision: 0,
});
type Props = {
  catalog: Catalog;
  refresh: () => Promise<Catalog>;
  library: Library;
  page: "products" | "categories" | "preview";
  target: string;
  report: (b: boolean) => void;
};
function Photo({ c, url }: { c?: Category; url: string }) {
  const Icon = c ? symbols[c.icon] : Box;
  return url ? <img loading="lazy" src={adminImage(url) + "?w=600"} alt="" /> : <Icon />;
}
export default function Products({
  catalog,
  library,
  refresh,
  page,
  target,
  report,
}: Props) {
  const { products, categories } = catalog;
  const tree = page === "categories",
    preview = page === "preview";
  const roots = categories.filter((c) => !c.parent);
  const ordered = roots.flatMap((c) => [
    c,
    ...categories.filter((k) => k.parent === c.id),
  ]);
  const path = (id: string) => categoryName(categories, id);
  const [filter, choose] = useState(""),
    [query, search] = useState(""),
    [status, select] = useState("");
  const [error, warn] = useState(""),
    [message, tell] = useState(""),
    [busy, wait] = useState(false);
  const [category, edit] = useState<Category | undefined>(() =>
    tree
      ? target === "new"
        ? fresh()
        : categories.find((c) => c.id === target)
      : undefined,
  );
  const [product, set] = useState<Product | undefined>(() =>
    page === "products"
      ? target === "new"
        ? blankProduct("")
        : products.find((p) => p.id === target)
      : undefined,
  );
  const [dirty, mark] = useState(false),
    [importing, start] = useState(!tree && target === "import"),
    [batch, read] = useState<Product[]>([]);
  const [detail, view] = useState<PreviewItem>(),
    [history, show] = useState<Snapshot[]>();
  useDirty(dirty || busy, report);
  function reset() {
    edit(undefined);
    set(undefined);
    start(false);
    read([]);
    mark(false);
    warn("");
    tell("");
    show(undefined);
  }
  async function close() {
    if (!busy && (!dirty || (await discard()))) reset();
  }
  async function save(
    op: string,
    value: unknown,
    msg: string,
    reveal?: string,
  ) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      tell("");
      await api("/api/admin/catalog/" + op, value);
      if (tree && reveal) expand((prev) => ({ ...prev, [reveal]: true }));
      reset();
      choose("");
      search("");
      select("");
      tell(msg);
      try {
        await refresh();
      } catch {
        warn("Mentve, de a lista frissítése sikertelen. Frissítsd az oldalt.");
      }
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const includes = (p: Product, id: string) =>
    !id ||
    p.category === id ||
    categories.some((c) => c.id === p.category && c.parent === id);
  const list = products.filter(
    (p) =>
      includes(p, filter) &&
      (preview
        ? p.state === "ready"
        : status
          ? p.state === status
          : p.state !== "archived") &&
      searchKey(
        [
          p.name,
          path(p.category),
          ...p.variants.flatMap((v) => [v.size, v.sku, v.detail, v.color]),
        ].join(" "),
      ).includes(searchKey(query)),
  );
  const errorBox = error && <Notice error>{error}</Notice>;
  const cancel = (
    <button type="button" onClick={close}>
      Mégse
    </button>
  );
  const picker = (
    <SearchBox
      value={query}
      set={search}
      placeholder="Név, cikkszám, méret vagy szín"
    />
  );
  const options = ordered.map((c) => (
    <option key={c.id} value={c.id}>
      {path(c.id)}
    </option>
  ));
  const feedback = (
    <>
      {message && <Notice>{message}</Notice>}
      {!category && !product && !importing && errorBox}
    </>
  );
  const [expanded, expand] = useState<Record<string, boolean>>({});
  function productRow(p: Product) {
    return (
      <button
        key={p.id}
        className="line"
        disabled={busy}
        onClick={() => set(p)}
      >
        <Photo url={p.image} />
        <span className="grow">
          {p.name}
          <small>
            {[tree ? p.variants[0].size : path(p.category), p.variants[0].sku]
              .filter(Boolean)
              .join(" · ")}{" "}
            · {p.variants.length} változat
          </small>
        </span>
        <Badge state={p.state === "draft" ? "product" : p.state} />
        <ChevronRight size={17} />
      </button>
    );
  }
  let treeView;
  if (tree) {
    const grouped = new Map<string, Product[]>();
    for (const item of products) {
      const group = grouped.get(item.category) ?? [];
      group.push(item);
      grouped.set(item.category, group);
    }
    const c = category;
    function patch(v: Partial<Category>) {
      if (c) {
        edit({ ...c, ...v });
        mark(true);
      }
    }
    const children = c && categories.some((k) => k.parent === c.id);
    treeView = (
      <>
        <div className="intro">
          <h1>Kategóriák</h1>
          <button className="primary" onClick={() => edit(fresh())}>
            <Plus size={17} />
            Új kategória
          </button>
        </div>
        <p className="mb-4">
          A fogantyúval húzd a sorokat a kívánt helyre, vagy kattints rá a
          sorrend beállításához. Az alkategóriák a saját főkategóriájukon belül
          mozgathatók. A termékeket másik kategóriára is húzhatod.
        </p>
        {feedback}
        <section className="panel">
          {ordered.map((k) => {
            const siblings = ordered.filter((c) => c.parent === k.parent);
            const items = grouped.get(k.id) ?? [];
            const open = !!expanded[k.id];
            const add = "Új termék – " + path(k.id);
            const rename = "Kategória szerkesztése – " + path(k.id);
            return (
              <div
                key={k.id}
                data-group={k.id}
                data-parent={k.parent ?? ""}
                className={k.parent ? "child" : "root"}
              >
                <div className="category-row">
                  <MoveHandle
                    item={k}
                    categories={ordered}
                    products={products}
                    disabled={busy || siblings.length < 2}
                    move={({ before }) => {
                      const i = siblings.indexOf(k);
                      if (
                        before === k.id ||
                        before === (siblings[i + 1]?.id ?? null)
                      )
                        return;
                      const next = siblings.filter((c) => c.id !== k.id);
                      next.splice(
                        before === null
                          ? next.length
                          : next.findIndex((c) => c.id === before),
                        0,
                        k,
                      );
                      void save(
                        "category-order",
                        {
                          parent: k.parent,
                          order: next.map(({ id, revision }) => ({
                            id,
                            revision,
                          })),
                        },
                        "Kategóriasorrend mentve.",
                      );
                    }}
                  />

                  <h2>
                    <button
                      className="plain"
                      aria-expanded={open}
                      aria-controls={"items-" + k.id}
                      onClick={() =>
                        expand((prev) => ({ ...prev, [k.id]: !prev[k.id] }))
                      }
                    >
                      <ChevronRight className="fold" size={18} />
                      <Photo c={k} url={k.image} />
                      <span>
                        {k.name}
                        <small>{items.length} termék</small>
                      </span>
                    </button>
                  </h2>
                  {!k.parent && (
                    <button
                      className="subcategory"
                      onClick={() => edit(fresh(k.id))}
                    >
                      Alkategória hozzáadása
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title={rename}
                    aria-label={rename}
                    onClick={() => edit(k)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    type="button"
                    className="primary add-item"
                    disabled={busy}
                    title={add}
                    aria-label={add}
                    onClick={() => set(blankProduct(k.id))}
                  >
                    <Plus size={19} />
                  </button>
                </div>
                <div
                  id={"items-" + k.id}
                  className="category-items"
                  hidden={!open}
                >
                  {open &&
                    (items.length ? (
                      items.map((item, i) => (
                        <div
                          key={item.id}
                          data-product={item.id}
                          className="sortable"
                        >
                          <MoveHandle
                            categories={ordered}
                            products={products}
                            item={item}
                            disabled={busy}
                            move={({ category, before }) => {
                              if (
                                category === item.category &&
                                (before === item.id ||
                                  before === (items[i + 1]?.id ?? null))
                              )
                                return;
                              void save(
                                "move",
                                {
                                  id: item.id,
                                  revision: item.revision,
                                  category,
                                  before,
                                },
                                category === item.category
                                  ? "Sorrend mentve."
                                  : "Áthelyezve – " + path(category),
                                category,
                              );
                            }}
                          />
                          {productRow(item)}
                        </div>
                      ))
                    ) : (
                      <p>Még nincs termék közvetlenül ebben a kategóriában.</p>
                    ))}
                </div>
              </div>
            );
          })}
        </section>
        {c && (
          <Dialog
            title={c.revision ? "Kategória szerkesztése" : "Új kategória"}
            close={close}
          >
            <form
              className="fields"
              onSubmit={(e) => {
                e.preventDefault();
                void save("category", c, "Kategória mentve.");
              }}
            >
              <fieldset disabled={busy}>
                <label>
                  Név
                  <input
                    required
                    maxLength={100}
                    value={c.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                <div className="pair">
                  <label>
                    Helye
                    <select
                      value={c.parent ?? ""}
                      disabled={children}
                      onChange={(e) =>
                        patch({ parent: e.target.value || null })
                      }
                    >
                      <option value="">Főszint</option>
                      {roots
                        .filter((k) => k.id !== c.id)
                        .map((k) => (
                          <option key={k.id} value={k.id}>
                            {k.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Sorrend
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      required
                      value={c.position}
                      onChange={(e) =>
                        patch({ position: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
                <strong>Menüikon</strong>
                <div className="symbols">
                  {icons.map((key, i) => {
                    const Icon = symbols[key];
                    return (
                      <button
                        type="button"
                        key={key}
                        aria-label={names[i]}
                        title={names[i]}
                        aria-pressed={key === c.icon}
                        onClick={() => patch({ icon: key })}
                      >
                        <Icon />
                      </button>
                    );
                  })}
                </div>
                <Picture
                  library={library}
                  label="Borítókép (opcionális)"
                  value={c.image}
                  pick={(m) => patch({ image: m?.url ?? "" })}
                />
                {errorBox}
                <div className="actions">
                  {!!c.revision &&
                    !children &&
                    !products.some((p) => p.category === c.id) && (
                      <button
                        type="button"
                        className="danger"
                        onClick={async () => {
                          if (
                            await ask(
                              "Törlöd a kategóriát?",
                              c.name,
                              "Törlés",
                              true,
                            )
                          )
                            await save("remove", c, "Kategória törölve.");
                        }}
                      >
                        Törlés
                      </button>
                    )}
                  {cancel}
                  <button className="primary">Mentés</button>
                </div>
              </fieldset>
            </form>
          </Dialog>
        )}
      </>
    );
  }
  if (treeView && !product) return <>{treeView}</>;
  if (preview) {
    const sanitized = previewCatalog(catalog);
    const matching = new Set(list.map((p) => p.id));
    const shown = sanitized.products.filter((p) => matching.has(p.id));
    return (
      <>
        <div className="intro">
          <h1>Katalógusnézet</h1>
          <button
            disabled={!sanitized.products.length}
            onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(sanitized, null, 2)], {
                  type: "application/json",
                }),
              );
              a.download = "katalogus-arak-nelkul.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}
          >
            Összes kész termék · JSON árak nélkül
          </button>
        </div>
        <p>
          Adminisztrátori előnézet · Csak a kész termékek jelennek meg,
          partnerárak nélkül.
        </p>
        <Releases catalog={catalog} refresh={refresh} />
        <div className="toolbar">
          {picker}
          <button
            onClick={() => {
              choose("");
              search("");
            }}
          >
            Minden termék
          </button>
        </div>
        {filter && (
          <button
            className="mb-4"
            onClick={() =>
              choose(categories.find((c) => c.id === filter)?.parent ?? "")
            }
          >
            ← {path(filter)}
          </button>
        )}
        <div className="tiles">
          {categories
            .filter((c) => c.parent === (filter || null))
            .map((c) => (
              <button key={c.id} onClick={() => choose(c.id)}>
                <Photo c={c} url={c.image} />
                {c.name}
                <small>
                  {
                    products.filter(
                      (p) => p.state === "ready" && includes(p, c.id),
                    ).length
                  }{" "}
                  termék
                </small>
              </button>
            ))}
        </div>
        <div className="tiles">
          {shown.map((p) => (
            <button key={p.id} onClick={() => view(p)}>
              <Photo url={p.image} />
              {p.name}
              <small>
                {p.variants[0].size} · {p.variants.length} változat
              </small>
            </button>
          ))}
        </div>
        {!list.length && (
          <Empty
            title="Nincs megjeleníthető termék"
            description="Adj egy termékhez képet és leírást, majd állítsd Kész állapotba."
          />
        )}
        {detail && (
          <Dialog title={detail.name} close={() => view(undefined)}>
            <img
              className="rounded-xl max-h-72 mx-auto"
              src={adminImage(detail.image) + "?w=820"}
              alt={detail.name}
            />
            <p className="whitespace-pre-line my-5">{detail.description}</p>
            {detail.variants.map((v) => (
              <div key={v.sku} className="line">
                <strong>{v.sku}</strong>
                {[v.size, v.color, v.detail].filter(Boolean).join(" · ")}
              </div>
            ))}
            {detail.documents.map((d, i) => (
              <a
                key={i}
                href={d.url}
                target="_blank"
                rel="noreferrer"
                className="block my-3 underline"
              >
                {d.name} ↗
              </a>
            ))}
          </Dialog>
        )}
      </>
    );
  }

  if (product) {
    const p = product;
    function patch(v: Partial<Product>) {
      set({ ...p, ...v });
      mark(true);
    }
    const vlist = p.variants;
    return (
      <>
        {treeView}
        <Dialog wide title={p.revision ? p.name : "Új termék"} close={close}>
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const validated = productInput(p);
                void save(
                  "products",
                  [validated],
                  "Termék mentve.",
                  validated.category,
                );
              } catch (e) {
                warn((e as Error).message);
              }
            }}
          >
            <fieldset disabled={busy}>
              <div className="editor-grid">
                <div>
                  <label>
                    Terméknév
                    <input
                      required
                      maxLength={160}
                      value={p.name}
                      onChange={(e) => patch({ name: e.target.value })}
                    />
                  </label>
                  <div className="pair">
                    <label>
                      Kategória
                      <select
                        required
                        value={p.category}
                        onChange={(e) => patch({ category: e.target.value })}
                      >
                        <option value="">Válassz…</option>
                        {options}
                      </select>
                    </label>
                    <label>
                      Egység
                      <select
                        value={p.unit}
                        onChange={(e) => patch({ unit: e.target.value })}
                      >
                        {units.map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Leírás
                    <textarea
                      rows={4}
                      maxLength={12000}
                      value={p.description}
                      onChange={(e) => patch({ description: e.target.value })}
                    />
                  </label>
                </div>
                <Picture
                  label="Termékfotó"
                  library={library}
                  value={p.image}
                  pick={(m) => patch({ image: m?.url ?? "" })}
                />
              </div>
              <h2>Változatok · {vlist.length}</h2>
              <p>
                A cikkszám kötelező és egyedi. A nettó partnerár forintban
                adható meg, egységenként.
              </p>
              {vlist.map((v, i) => (
                <div className="variant" key={i}>
                  {(["sku", "size", "color", "detail"] as const).map(
                    (key, j) => (
                      <label key={key}>
                        {["Cikkszám", "Méret", "Szín", "Jellemző"][j]}
                        <input
                          required={j === 0}
                          maxLength={[64, 120, 100, 240][j]}
                          value={v[key]}
                          onChange={(e) =>
                            patch({
                              variants: vlist.map((x, k) =>
                                k === i ? { ...x, [key]: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </label>
                    ),
                  )}
                  <label>
                    Nettó Ft
                    <input
                      type="number"
                      min={0}
                      max={999999999}
                      value={v.price ?? ""}
                      onChange={(e) =>
                        patch({
                          variants: vlist.map((x, k) =>
                            k === i
                              ? {
                                  ...x,
                                  price:
                                    e.target.value === ""
                                      ? null
                                      : Number(e.target.value),
                                }
                              : x,
                          ),
                        })
                      }
                    />
                  </label>
                  <div className="flex">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label="Változat másolása"
                      title="Változat másolása"
                      disabled={vlist.length >= 100}
                      onClick={() =>
                        patch({ variants: [...vlist, { ...v, sku: "" }] })
                      }
                    >
                      <Copy size={17} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label="Változat törlése"
                      disabled={vlist.length === 1}
                      onClick={async () => {
                        if (
                          !v.sku ||
                          (await ask(
                            "Törlöd a változatot?",
                            v.sku,
                            "Törlés",
                            true,
                          ))
                        )
                          patch({ variants: vlist.filter((_, k) => k !== i) });
                      }}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                disabled={vlist.length >= 100}
                onClick={() => patch({ variants: [...vlist, blankVariant()] })}
              >
                + Változat
              </button>
              <h2>Dokumentumok</h2>
              {p.documents.map((d, i) => (
                <div className="docrow" key={i}>
                  {(["name", "url"] as const).map((key) => (
                    <label key={key}>
                      {key === "name" ? "Megnevezés" : "HTTPS-hivatkozás"}
                      <input
                        type={key === "url" ? "url" : "text"}
                        required
                        value={d[key]}
                        onChange={(e) =>
                          patch({
                            documents: p.documents.map((x, k) =>
                              k === i ? { ...x, [key]: e.target.value } : x,
                            ),
                          })
                        }
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    aria-label="Dokumentum törlése"
                    className="icon-btn danger"
                    onClick={() =>
                      patch({
                        documents: p.documents.filter((_, k) => k !== i),
                      })
                    }
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                disabled={p.documents.length >= 12}
                onClick={() =>
                  patch({ documents: [...p.documents, { name: "", url: "" }] })
                }
              >
                + Dokumentum
              </button>
              <div className="toolbar">
                {!!p.revision && (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          show(
                            await api<Snapshot[]>(
                              "/api/admin/catalog/history/" + p.id,
                            ),
                          );
                        } catch (e) {
                          warn((e as Error).message);
                        }
                      }}
                    >
                      <History size={16} />
                      Előzmények
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (dirty && !(await discard())) return;
                        set({
                          ...p,
                          id: crypto.randomUUID(),
                          revision: 0,
                          state: "draft",
                          name: p.name + " másolata",
                          variants: vlist.map((v) => ({ ...v, sku: "" })),
                        });
                        mark(true);
                        warn("");
                      }}
                    >
                      <Copy size={16} />
                      Új másolat
                    </button>
                  </>
                )}
              </div>
              <p>
                A Kész állapothoz kép és leírás kell. A mentés csak a fejlesztői
                katalógust módosítja.
              </p>
              <div className="actions">
                {errorBox}
                <select
                  aria-label="Állapot"
                  value={p.state}
                  onChange={(e) =>
                    patch({ state: e.target.value as Product["state"] })
                  }
                >
                  {Object.entries(states).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
                {cancel}
                <button className="primary" disabled={busy}>
                  {busy ? "Mentés…" : "Mentés"}
                </button>
              </div>
            </fieldset>
          </form>
          {history && (
            <Dialog title="Korábbi verziók" close={() => show(undefined)}>
              {history.map((h) => (
                <button
                  key={h.revision}
                  className="line"
                  disabled={h.revision >= p.revision}
                  onClick={async () => {
                    if (
                      await ask(
                        "Betöltöd ezt a verziót?",
                        "A szerkesztő tartalma lecserélődik. A visszaállítást mentéssel véglegesítheted.",
                        "Betöltés",
                      )
                    ) {
                      patch({
                        ...h.snapshot,
                        id: p.id,
                        revision: p.revision,
                        state: "draft",
                      });
                      show(undefined);
                    }
                  }}
                >
                  {h.revision}. {h.snapshot.name}
                  <small>
                    {new Date(h.updated).toLocaleString("hu-HU")} · {h.editor}
                  </small>
                </button>
              ))}
            </Dialog>
          )}
        </Dialog>
      </>
    );
  }
  return (
    <>
      <div className="intro">
        <div>
          <h1>Termékek</h1>
          <p>
            {products.length} termék ·{" "}
            {products.reduce((n, p) => n + p.variants.length, 0)} változat
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => start(true)}>CSV-import</button>
          <button className="primary" onClick={() => set(blankProduct(filter))}>
            <Plus size={16} />
            Új termék
          </button>
        </div>
      </div>
      {feedback}
      <div className="toolbar">
        {picker}
        <select
          aria-label="Kategória"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Minden kategória</option>
          {options}
        </select>
        <select
          aria-label="Státusz"
          value={status}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Aktív termékek</option>
          {Object.entries(states).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {list.length ? (
        <>
          <section className="panel">{list.map((p) => productRow(p))}</section>
          <div className="toolbar">
            <small>{list.length} találat</small>
            <button onClick={() => download(catalog, list)}>
              CSV-lista árak nélkül
            </button>
          </div>
        </>
      ) : products.length ? (
        <Empty
          title="Nincs találat"
          description="Próbálj másik cikkszámot vagy kategóriát."
        >
          <button
            onClick={() => {
              choose("");
              search("");
              select("");
            }}
          >
            Szűrők törlése
          </button>
        </Empty>
      ) : (
        <Empty
          title="Az első termék hozzáadása"
          description="Kezdd a névvel, kategóriával és cikkszámmal. A képet és a részleteket később is pótolhatod."
        >
          <button onClick={() => set(blankProduct(filter))}>
            Piszkozat létrehozása
          </button>
        </Empty>
      )}
      {importing && (
        <Dialog title="Termékek importálása" close={close}>
          <p>
            Legfeljebb 10 új termék, változatonként egy sor. Azonos név és
            kategória esetén a sorokat összevonjuk. Az ár opcionális.
          </p>
          <p className="my-4">
            Kategória például{" "}
            <strong>{path(ordered[1]?.id ?? ordered[0]?.id)}</strong>
          </p>
          <button onClick={() => download(catalog, [])}>
            Üres sablon letöltése
          </button>
          <label className="block my-5">
            UTF-8 CSV · pontosvessző
            <input
              className="block w-full my-3"
              type="file"
              accept=".csv"
              disabled={busy}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                read([]);
                warn("");
                if (!f) return;
                wait(true);
                try {
                  if (f.size > 400000)
                    throw Error("Legfeljebb 400 kB-os fájlt válassz.");
                  read(parse(await f.text(), catalog));
                } catch (e) {
                  warn((e as Error).message);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          {batch.map((p) => (
            <div key={p.id} className="my-3">
              <strong>
                {p.name} · {path(p.category)}
              </strong>
              {p.variants.map((v) => (
                <small key={v.sku}>
                  {v.sku} · {v.size} · {money(v.price)}
                </small>
              ))}
            </div>
          ))}
          {errorBox}
          <div className="actions">
            {cancel}
            <button
              className="primary"
              disabled={busy || !batch.length}
              onClick={() =>
                save(
                  "products",
                  batch,
                  "Importálás kész. A termékek piszkozatként elmentve.",
                )
              }
            >
              {batch.length} termék mentése
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

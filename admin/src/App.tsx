import MediaStorage from "./MediaStorage";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import {
  UsersRound,
  Fence,
  LogOut,
  ArrowRight,
  LayoutDashboard,
  Images,
  PackageOpen,
  FolderTree,
  PanelsTopLeft,
  BookOpen,
  Menu,
  X,
  GalleryHorizontalEnd,
  RefreshCw,
  Plus,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  ImageOff,
  Search,
} from "lucide-react";
import { api, ask, discard } from "./dialogs";
import { Badge, MediaBrowser, Notice, Dialog, SearchBox } from "./common";
import type { Media, Row } from "../shared";
import type { Catalog } from "../catalog";
import { searchKey } from "../catalog";
import { labels, type Block } from "../content";
import References from "./References";
import "./style.css";
const Members = lazy(()=>import("./Members"));
const Content = lazy(() => import("./Content"));
const Products = lazy(() => import("./Products"));
const pages = [
  ["home", "Áttekintés", LayoutDashboard],
  ["categories", "Kategóriák", FolderTree],
  ["products", "Termékek", PackageOpen],
  ["preview", "Katalógusnézet", BookOpen],
  ["references", "Referenciamunkák", Images],
  ["content", "Weboldal tartalma", PanelsTopLeft],
  ["media", "Médiatár", GalleryHorizontalEnd],
  ["users","Felhasználók",UsersRound],
] as const;
type Page = (typeof pages)[number][0];
type Data = {
  rows: Row[];
  images: Media[];
  brands: { name: string; id: string }[];
  types: string[];
  draftMode: boolean;
};
const pageFromHash = () =>
  pages.find((p) => p[0] === location.hash.slice(1))?.[0] ?? "home";
const statusOf = (i: Row) =>
  i.revision ? "local" : (i.cmsStatus ?? (i.published ? "published" : "draft"));
function Brand() {
  return (
    <div className="flex items-center gap-3 font-bold tracking-tight text-xl">
      <Fence size={32} /> Szegedkerítés
    </div>
  );
}

async function auth(login: boolean) {
  const res = await fetch(
    "/api/auth/" + (login ? "sign-in/social" : "sign-out"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        login ? { provider: "google", callbackURL: location.origin + "/" } : {},
      ),
    },
  );
  if (!res.ok) throw new Error();
  if (login) {
    const url = new URL(((await res.json()) as { url: string }).url);
    if (url.origin !== "https://accounts.google.com") throw new Error();
    location.assign(url.href);
  } else location.replace("/");
}

export function App() {
  const [sequence, bump] = useState(0);
  const [page, show] = useState<Page>(pageFromHash),
    [target, setTarget] = useState(""),
    [mobile, drawer] = useState(false);
  const [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [finder, find] = useState(false),
    [search, setSearch] = useState("");
  const [status, setStatus] = useState("loading"),
    [message, setMessage] = useState(""),
    [email, setEmail] = useState("");
  const [data, setData] = useState<Data>(),
    [catalogImages, setCatalogImages] = useState<Media[]>([]),
    [catalog, setCatalog] = useState<Catalog>(),
    [content, setBlocks] = useState<{ rows: Block[]; draftMode: boolean }>();
  const blocks = content?.rows;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const problem = useCallback(
    (area: string, err: unknown) =>
      setErrors((prev) => ({ ...prev, [area]: (err as Error).message })),
    [],
  );
  const refreshCMS = useCallback(async () => {
    const value = await api<Data>("/api/admin/references");
    setData(value);
    setErrors((prev) => ({ ...prev, cms: "" }));
    return value;
  }, []);
  const refreshProducts = useCallback(async () => {
    const {images, ...value} = await api<Catalog & {images:Media[]}>("/api/admin/catalog");
    setCatalogImages(images);
    setCatalog(value);
    setErrors((prev) => ({ ...prev, products: "" }));
    return value;
  }, []);
  const refreshBlocks = useCallback(async () => {
    const value = await api<{ rows: Block[]; draftMode: boolean }>(
      "/api/admin/content",
    );
    setBlocks(value);
    setErrors((prev) => ({ ...prev, blocks: "" }));
  }, []);
  const [admin,setAdmin]=useState(false);
  const visiblePages=pages.filter(([key])=>admin || key!=="users");
  const [cms, setCms] = useState(true);
  const refresh = useCallback(
    async (enabled: boolean) => {
      setBusy(true);
      await Promise.all([
        enabled && refreshCMS().catch((e) => problem("cms", e)),
        refreshProducts().catch((e) => problem("products", e)),
        enabled && refreshBlocks().catch((e) => problem("blocks", e)),
      ]);
      setBusy(false);
    },
    [refreshCMS, refreshProducts, refreshBlocks, problem],
  );
  useEffect(() => {
    void fetch("/api/admin/session")
      .then(async (res) => {
        const result = (await res.json()) as {
          email: string;
          error: string;
          role:string;
          cms: boolean;
        };
        if (!res.ok) {
          setStatus(result.error ?? "unavailable");
          return;
        }
        setAdmin(result.role==="admin");
        setEmail(result.email);
        setStatus("ready");
        setCms(result.cms);
        void refresh(result.cms);
      })
      .catch(() => setStatus("unavailable"));
  }, [refresh]);
  async function go(to: Page, id = "", fromHistory = false) {
    if (dirty && !(await discard())) {
      if (fromHistory) history.pushState(null, "", "#" + page);
      return;
    }

    if (!fromHistory && to !== page) history.pushState(null, "", "#" + to);
    setDirty(false);
    drawer(false);
    find(false);
    setSearch("");
    bump((x) => x + 1);
    setTarget(id);
    show(to);
    scrollTo(0, 0);
  }
  useEffect(() => {
    const back = () => {
      void go(pageFromHash(), "", true);
    };
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") drawer(false);
      if (
        email &&
        (e.ctrlKey || e.metaKey) &&
        e.key === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        find(true);
      }
    };
    addEventListener("popstate", back);
    addEventListener("beforeunload", guard);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("popstate", back);
      removeEventListener("beforeunload", guard);
      removeEventListener("keydown", key);
    };
  });
  const logout = async () => {
    if (
      !(await ask(
        "Kijelentkezés",
        dirty ? "A még nem mentett változtatások elvesznek." : email,
        "Kijelentkezés",
      ))
    )
      return;
    setDirty(false);
    auth(false).catch(() => {
      setDirty(dirty);
      setMessage("A kijelentkezés sikertelen.");
    });
  };
  if (!email)
    return (
      <main className="grid min-h-dvh lg:grid-cols-2">
        <div className="relative hidden lg:block">
          <img
            src="/hero.webp"
            alt=""
            className="absolute size-full object-cover"
          />
          <div className="absolute inset-0 bg-linear-to-t from-emerald-950/85 to-transparent" />
          <div className="absolute bottom-14 left-14 text-white">
            <Brand />
          </div>
        </div>
        <div className="grid place-items-center p-7 bg-white">
          <section className="w-full max-w-sm space-y-6">
            <div className="lg:hidden">
              <Brand />
            </div>
            <p className="eyebrow">Adminisztráció</p>
            <h1>Bejelentkezés</h1>
            {status === "loading" ? (
              <p>Kapcsolódás…</p>
            ) : status === "unavailable" ? (
              <button onClick={() => location.reload()}>Betöltés újra</button>
            ) : (
              <>
                <p>
                  Használd a tartalomkezeléshez engedélyezett Google-fiókodat.
                </p>
                {status === "denied" ? (
                  <button onClick={logout}>Kijelentkezés</button>
                ) : (
                  <button
                    className="primary w-full"
                    disabled={status === "configuration" || busy}
                    onClick={() => {
                      setBusy(true);
                      auth(true).catch(() => {
                        setBusy(false);
                        setMessage("Nem indult el a bejelentkezés.");
                      });
                    }}
                  >
                    Belépés Google-fiókkal <ArrowRight size={18} />
                  </button>
                )}
                {status === "configuration" && (
                  <p className="note">
                    A Google-belépés beállítása még hiányos.
                  </p>
                )}
                {(status === "denied" ||
                  new URLSearchParams(location.search).has("error")) && (
                  <p role="alert">A belépést nem sikerült engedélyezni.</p>
                )}
              </>
            )}
            <p role="status">{message}</p>
          </section>
        </div>
      </main>
    );

  const library = {
    catalogMedia:true,
    images:catalogImages,
    onUpload:(img:Media)=>setCatalogImages(prev=>[img,...prev.filter(i=>i.id!==img.id)]),
  };
  const title = pages.find((p) => p[0] === page)![1];
  const issues = Object.entries(errors).filter(([, v]) => v);
  const results: { name: string; page: Page; id: string; extra?: string }[] = [
    ...visiblePages.map(([page, name]) => ({ name, page, id: "" })),
    ...(data?.rows ?? []).map((r) => ({
      name: r.title || r.name,
      page: "references" as const,
      id: r.id,
      extra: r.fenceType + " " + r.brand,
    })),
    ...(blocks ?? []).map((i) => ({
      name: labels[i.name] ?? i.name,
      page: "content" as const,
      id: i.id,
      extra: i.title,
    })),
    ...(catalog?.products ?? []).map((p) => ({
      name: p.name,
      page: "products" as const,
      id: p.id,
      extra: p.variants.map((v) => v.sku).join(" "),
    })),
    ...(catalog?.categories ?? []).map((c) => ({
      name: c.name,
      page: "categories" as const,
      id: c.id,
    })),
  ];
  const matches = results
    .filter((i) =>
      searchKey(i.name + " " + (i.extra ?? "")).includes(searchKey(search)),
    )
    .slice(0, 20);
  const refs = data?.rows ?? [];
  const drafts = refs.filter((i) => statusOf(i) !== "published");
  const pending = (blocks ?? []).filter(
    (i) => i.revision || i.status !== "published",
  );
  const missing = refs.filter((i) => !i.image);
  const stats = [
    [
      "products",
      "Termék",
      catalog?.products.filter((p) => p.state !== "archived").length,
      PackageOpen,
    ],
    ["references", "Referencia", data?.rows.length, Images],
    ["content", "Tartalmi blokk", blocks?.length, PanelsTopLeft],
    ["media", "Kép", catalogImages.length, GalleryHorizontalEnd],
  ] as const;
  return (
    <div className="shell">
      {mobile && (
        <button
          className="veil"
          aria-label="Menü bezárása"
          onClick={() => drawer(false)}
        />
      )}
      <aside className={mobile ? "rail shown" : "rail"}>
        <div className="rail-brand">
          <Brand />
          <button
            className="only-mobile icon-btn"
            aria-label="Bezárás"
            onClick={() => drawer(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {visiblePages.map(([key, label, Icon], index) => (
            <div key={key}>
              {index === 1 && <p>Termékkatalógus</p>}
              {index === 4 && <p>Weboldal</p>}
              {key==="users" && <p>Beállítások</p>}
              <button
                aria-current={key === page ? "page" : undefined}
                onClick={() => go(key)}
              >
                <Icon size={19} />
                {label}
              </button>
            </div>
          ))}
        </nav>
        <div className="profile">
          <span>{email[0].toUpperCase()}</span>
          <div>
            <b>{admin?"Adminisztrátor":"Szerkesztő"}</b>
            <small title={email}>{email}</small>
          </div>
          <button
            aria-label="Kijelentkezés"
            title="Kijelentkezés"
            onClick={logout}
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="top">
          <button
            className="icon-btn only-mobile"
            aria-label="Menü"
            onClick={() => drawer(true)}
          >
            <Menu />
          </button>
          <div className="crumb">
            <span>Admin</span>
            <ChevronRight size={14} />
            {title}
          </div>
          <button
            className="finder"
            onClick={() => find(true)}
            aria-label="Gyorskeresés"
          >
            <Search size={16} />
            <span>Gyorskeresés</span>
            <kbd>Ctrl K</kbd>
          </button>
          <button
            className="icon-btn"
            title="Adatok frissítése"
            aria-label="Adatok frissítése"
            disabled={busy || dirty}
            onClick={() => page==="users" ? location.reload() : void refresh(cms)}
          >
            <RefreshCw size={17} className={busy ? "animate-spin" : ""} />
          </button>
          <span className="environment" title="Cloudflare D1">
            Tesztprojekt
          </span>
        </header>
        <main className="workspace-main" key={page + target + sequence}>
          {message && <Notice error>{message}</Notice>}
          {issues.map(([k, v]) => (
            <Notice error key={k}>
              {k === "cms"
                ? "Médiatár és referenciák"
                : k === "products"
                  ? "Katalógus"
                  : "Tartalom"}{" "}
              · {v}{" "}
              <button
                onClick={() => void refresh(cms)}
                disabled={dirty || busy}
              >
                Újra
              </button>
            </Notice>
          ))}
          <Suspense fallback={<p role="status">Betöltés…</p>}>
            {!cms && (
              <Notice>
                A tartalomkezelés nem elérhető. A kategóriák és a
                termékpiszkozatok már szerkeszthetők.
              </Notice>
            )}
            {page==="users" ? (admin ? <Suspense fallback={<p>Betöltés…</p>}><Members email={email}/></Suspense> : <p>A felhasználókat csak adminisztrátor kezelheti.</p>) : page === "home" ? (
              <>
                <div className="intro">
                  <div>
                    <p className="eyebrow">Szegedkerítés</p>
                    <h1>Áttekintés</h1>
                    <p>
                      A változások a tesztprojektben és a fejlesztői
                      katalógusban maradnak.
                    </p>
                  </div>
                  <button
                    className="primary"
                    disabled={!catalog}
                    onClick={() => go("products", "new")}
                  >
                    <Plus size={18} />
                    Új termék
                  </button>
                </div>
                <div className="stats">
                  {stats.map(([to, label, n, Icon]) => (
                    <button key={to} onClick={() => go(to)}>
                      <Icon />
                      <strong>{n ?? "…"}</strong>
                      <span>{label}</span>
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
                <div className="dashboard">
                  <section className="panel">
                    <div className="panel-head">
                      <h2>Folyamatban</h2>
                      <FilePenLine size={19} />
                    </div>
                    {(cms && (!data || !blocks)) || !catalog ? (
                      <p className="p-5">
                        A teljes lista az adatok betöltése után jelenik meg.
                      </p>
                    ) : (
                      <>
                        {drafts.map((i) => (
                          <button
                            className="line"
                            key={i.id}
                            onClick={() => go("references", i.id)}
                          >
                            {i.title}
                            <Badge state={statusOf(i)} />
                          </button>
                        ))}
                        {pending.map((i) => (
                          <button
                            className="line"
                            key={i.id}
                            onClick={() => go("content", i.id)}
                          >
                            {titleOf(i)}
                            <Badge state={i.revision ? "local" : i.status} />
                          </button>
                        ))}
                        {catalog.products
                          .filter((p) => p.state === "draft")
                          .slice(0, 5)
                          .map((p) => (
                            <button
                              className="line"
                              key={p.id}
                              onClick={() => go("products", p.id)}
                            >
                              {p.name}
                              <Badge state="product" />
                            </button>
                          ))}
                        {!drafts.length &&
                          !pending.length &&
                          !catalog.products.some(
                            (p) => p.state === "draft",
                          ) && (
                            <>
                              <p className="p-5">
                                Nincsenek függőben lévő piszkozatok.
                              </p>
                              {!catalog.products.length && (
                                <div className="first-run">
                                  <h2>A katalógus feltöltése</h2>
                                  <p>
                                    {catalog.categories.length} kategória áll
                                    rendelkezésre. Rögzíts egy terméket, vagy
                                    importálj több változatot CSV-fájlból.
                                  </p>
                                  <button onClick={() => go("categories")}>
                                    Kategóriák áttekintése{" "}
                                    <ArrowRight size={16} />
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        {missing.length > 0 && (
                          <>
                            <h3 className="subhead">
                              <ImageOff size={16} />
                              Kép nélküli referenciák · {missing.length}
                            </h3>
                            {missing.map((i) => (
                              <button
                                className="line"
                                key={i.id}
                                onClick={() => go("references", i.id)}
                              >
                                {i.title || i.name}
                                <span>
                                  Kép hozzáadása <ArrowRight size={15} />
                                </span>
                              </button>
                            ))}
                          </>
                        )}
                      </>
                    )}
                  </section>
                  <div className="grid gap-5 content-start">
                    <section className="panel shortcut">
                      <div className="panel-head">
                        <h2>Gyorsműveletek</h2>
                      </div>
                      <button
                        className="line"
                        onClick={() => go("references", "new")}
                      >
                        <Plus />
                        Új referencia
                      </button>
                      <button
                        className="line"
                        onClick={() => go("categories", "new")}
                      >
                        <FolderTree />
                        Új kategória
                      </button>
                      <button
                        className="line"
                        onClick={() => go("products", "import")}
                      >
                        <ClipboardList />
                        Termékek importálása
                      </button>
                    </section>
                    <button
                      className="catalog-link"
                      onClick={() => go("preview")}
                    >
                      <BookOpen />
                      <strong>Katalógus előnézete</strong>
                      <span>
                        Megnyitás <ArrowRight size={16} />
                      </span>
                    </button>
                  </div>
                </div>
              </>
            ) : !cms &&
              (page === "content" ||
                page === "references") ? (
              <h1>{title}</h1>
            ) : page === "content" ? (
              content ? (
                <Content
                  {...library}
                  catalog={content}
                  refresh={() =>
                    refreshBlocks().catch((e) => problem("blocks", e))
                  }
                  onEdit={setDirty}
                  target={target}
                />
              ) : (
                <p>Blokkok betöltése…</p>
              )
            ) : page === "media" ? (
              <>
                <h1>Médiatár</h1>
                {admin && <MediaStorage count={catalogImages.length}/>}
                <p>A képek csak publikált tartalomban vagy megosztott katalógusban érhetők el nyilvánosan.</p>
                <MediaBrowser {...library} report={setDirty} />
              </>
            ) : page === "references" ? (
              data ? (
                <References
                  {...library}
                  data={data}
                  load={refreshCMS}
                  report={setDirty}
                  target={target}
                />
              ) : (
                <p>Referenciák betöltése…</p>
              )
            ) : catalog ? (
              <Products
                page={page}
                target={target}
                catalog={catalog}
                refresh={refreshProducts}
                library={library}
                report={setDirty}
              />
            ) : (
              <p>Katalógus betöltése…</p>
            )}
          </Suspense>
        </main>
      </div>
      {finder && (
        <Dialog
          title="Gyorskeresés"
          close={() => {
            find(false);
            setSearch("");
          }}
        >
          <SearchBox
            value={search}
            set={setSearch}
            placeholder="Termék, cikkszám, referencia vagy blokk…"
          />
          <div className="mt-4">
            {matches.map((i) => (
              <button
                className="line"
                key={i.page + i.id}
                onClick={() => void go(i.page, i.id)}
              >
                {i.name}
                <small>{pages.find(([p]) => p === i.page)?.[1]}</small>
              </button>
            ))}
            {!matches.length && <p>Nincs találat.</p>}
          </div>
        </Dialog>
      )}
    </div>
  );
}
function titleOf(i: Block) {
  return labels[i.name] ?? i.name;
}

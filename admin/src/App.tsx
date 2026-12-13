import { lazy, Suspense, useEffect, useState } from "react";
import { uploadImage } from "./upload";
import {
  Fence,
  LogOut,
  Plus,
  Search,
  Pencil,
  Image,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { Input } from "./input";
import { empty, type Row, type Fields, type Media } from "../shared";
import "./style.css";

const endpoint = "/api/admin/references";
const Content = lazy(() => import("./Content"));
const labels: Record<keyof Fields, string> = {
  title: "Megjelenő cím",
  name: "Belső név",
  date: "Kivitelezés dátuma",
  fenceType: "Kerítéstípus",
  brand: "Márka",
  image: "Referenciakép",
};
type Data = {
  rows: Row[];
  email: string;
  brands: { id: string; name: string }[];
  images: Media[];
  types: string[];
  draftMode: boolean;
};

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
  const [section, setSection] = useState(false);
  const [editing, setEditing] = useState(false);
  const [data, setData] = useState<Data>();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [row, edit] = useState<Row>();
  const [busy, setBusy] = useState(false);
  const [mediaQuery, setMediaQuery] = useState("");

  async function load() {
    const res = await fetch(endpoint);
    if (!res.ok) {
      setData(undefined);
      const error = ((await res.json()) as { error: string }).error;
      setStatus(
        ["denied", "login", "configuration"].includes(error)
          ? error
          : "unavailable",
      );
      return;
    }
    const refreshed = (await res.json()) as Data;
    setData(refreshed);
    setStatus("ready");
    return refreshed;
  }
  useEffect(() => {
    load().catch(() => setStatus("unavailable"));
  }, []);
  const logout = () =>
    auth(false).catch(() => setMessage("A kijelentkezés sikertelen."));
  if (!data)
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

  async function save(item: Row, discard = false) {
    if (
      discard &&
      !confirm("Elveted a piszkozatot? A publikált tartalom változatlan marad.")
    )
      return;
    setBusy(true);
    try {
      const res = await fetch(endpoint + "/" + encodeURIComponent(item.id), {
        method: discard ? "DELETE" : "PUT",
        headers: {
          "Content-Type": "application/json",
          "If-Match": String(item.revision),
        },
        body: discard ? undefined : JSON.stringify(item),
      });
      if (!res.ok) {
        setMessage(
          res.status === 409
            ? "Más már módosította a piszkozatot. Másold ki a változtatásaidat, majd frissítsd az oldalt."
            : res.status === 400
              ? "Ellenőrizd a címet, a dátumot és a kép URL-jét."
              : "A mentés sikertelen. Ellenőrizd a bejelentkezést.",
        );
        return;
      }
      edit(undefined);
      setMessage(
        discard
          ? "Piszkozat elvetve."
          : "Csak a helyi piszkozatot mentettük. A DatoCMS nem változott.",
      );
      setQuery("");
      await load();
    } catch {
      setMessage("Kapcsolati hiba. Frissítés után ellenőrizd a mentést.");
    } finally {
      setBusy(false);
    }
  }
  async function send(item: Row, action: string, label: string) {
    if (!confirm(label + " a tesztprojektben?\n" + item.title)) return;
    setBusy(true);
    try {
      const publishAfterSave = action === "savePublish";
      const request = async (target: Row, operation: string) =>
        fetch(
          endpoint + "/" + encodeURIComponent(target.id) + "/" + operation,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...target, draftMode: data?.draftMode }),
          },
        );
      const res = await request(item, publishAfterSave ? "save" : action);
      const result = (await res.json()) as {
        id: string;
        version: string;
        message?: string;
        retained?: boolean;
      };
      if (!res.ok) {
        setMessage(
          result.message ??
            (res.status === 409
              ? "Elavult változat. Frissítsd a listát."
              : "A művelet nem sikerült. Ellenőrizd a tesztprojektet."),
        );
        scrollTo(0, 0);
        return;
      }
      open();
      const refresh = async () =>
        (await load())?.rows.find((r) => r.id === result.id);
      let saved = await refresh();
      if (result.retained || saved?.revision) {
        setMessage(
          "A CMS-művelet után helyi piszkozat maradt. Ellenőrizd a változatokat.",
        );
        return;
      }
      if (publishAfterSave) {
        if (!saved || !result.version || saved.version !== result.version) {
          setMessage(
            "A mentett verziót nem sikerült azonosítani, ezért a publikálás leállt.",
          );
          return;
        }
        if (saved.cmsStatus !== "published") {
          const publication = await request(saved, "publish");
          if (!publication.ok) {
            setMessage(
              "A DatoCMS mentés sikerült, a publikálás nem. Nyisd meg újra a CMS-piszkozatot.",
            );
            return;
          }
          saved = await refresh();
        }
      }
      if (
        publishAfterSave ||
        action === "publish" ||
        (action === "save" && !data?.draftMode)
      ) {
        setMessage(
          saved?.cmsStatus === "published" &&
            !saved.revision &&
            (Object.keys(empty) as (keyof Fields)[]).every(
              (k) => saved?.[k] === item[k].trim(),
            )
            ? "Publikálva a tesztprojektben."
            : "A publikálás eredményét nem sikerült igazolni. Frissítsd a listát.",
        );
      } else if (action === "save")
        setMessage("Mentve a DatoCMS-be. A publikálás külön lépés.");
      else if (action === "unpublish")
        setMessage(
          saved?.cmsStatus === "draft"
            ? "Publikálás visszavonva."
            : "A visszavonást nem sikerült igazolni.",
        );
      else
        setMessage(
          saved ? "A törlést nem sikerült igazolni." : "Referencia törölve.",
        );
    } catch {
      setMessage("Ellenőrizd a DatoCMS állapotát az újrapróbálás előtt.");
      scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (!row || !data) return;
    if (file.size > 8 * 1024 * 1024) {
      setMessage("A kép legfeljebb 8 MB lehet.");
      scrollTo(0, 0);
      return;
    }
    setBusy(true);
    setMessage("Kép feltöltése folyamatban…");
    try {
      const image = await uploadImage(file);
      setData({
        ...data,
        images: [image, ...data.images.filter((i) => i.id !== image.id)],
      });
      edit({ ...row, image: image.url });
      setMessage(
        "A kép a tesztprojekt médiatárába került. Mentsd a referenciát a hozzárendeléshez.",
      );
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
      scrollTo(0, 0);
    }
  }
  const original = data.rows.find((i) => i.id === row?.id);
  const unchanged =
    row &&
    original &&
    Object.keys(empty).every(
      (key) => row[key as keyof Fields] === original[key as keyof Fields],
    ) &&
    row.brandId === original.brandId;
  const visible = data.rows.filter((item) =>
    [item.title, item.name, item.brand, item.fenceType]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function open(item?: Row) {
    edit(item);
    setMediaQuery("");
    setMessage("");
    scrollTo(0, 0);
  }
  return (
    <>
      <header className="bg-[#0f4432] text-white">
        <div className="wrap flex items-center justify-between gap-4 py-5">
          <Brand />
          <span className="ml-auto hidden sm:block text-sm">{data.email}</span>
          <button
            className="border-white/30 bg-transparent"
            onClick={logout}
            aria-label="Kijelentkezés"
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>
      <main className="wrap py-9">
        <p className="eyebrow">Tesztprojekt · 240505</p>
        <nav className="my-4 flex flex-wrap gap-2">
          <button
            className={!section ? "primary" : ""}
            disabled={editing}
            onClick={() => setSection(false)}
          >
            Referenciamunkák
          </button>
          <button
            className={section ? "primary" : ""}
            disabled={!!row || busy}
            onClick={() => {
              setMessage("");
              setSection(true);
            }}
          >
            Weboldal tartalma
          </button>
        </nav>
        {section ? (
          <Suspense fallback={<p>Betöltés…</p>}>
            <Content
              images={data.images}
              onEdit={setEditing}
              onUpload={(img) =>
                setData({
                  ...data,
                  images: [img, ...data.images.filter((i) => i.id !== img.id)],
                })
              }
            />
          </Suspense>
        ) : (
          <>
            {message && (
              <p className="note" role="status">
                {message}
              </p>
            )}
            {row ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  save(row);
                }}
              >
                <fieldset disabled={busy}>
                  <h1>
                    {row.version || row.revision
                      ? "Referencia szerkesztése"
                      : "Új referencia"}
                  </h1>
                  {row.legacyChanges && (
                    <p className="note break-words">
                      Korábbi helyi piszkozat. Mentés előtt ellenőrizd az
                      eltéréseket a CMS-hez képest.{" "}
                      {row.legacyChanges.join(" · ")}
                    </p>
                  )}
                  <p>
                    A helyi piszkozat csak az adminban látszik.{" "}
                    {data.draftMode
                      ? "A DatoCMS-változatot külön publikálhatod."
                      : "A DatoCMS-be mentés azonnal publikál a tesztprojektben."}
                  </p>
                  <section className="my-6 grid gap-6 rounded-xl bg-white p-6 md:grid-cols-2">
                    {row.image.startsWith(
                      "https://www.datocms-assets.com/",
                    ) && (
                      <img
                        className="w-full rounded-lg max-h-72 object-cover md:col-span-2"
                        src={row.image}
                        alt={row.title}
                      />
                    )}
                    {(["title", "name", "date"] as const).map((key) => (
                      <label
                        key={key}
                        className="grid gap-2 text-sm font-medium"
                      >
                        {labels[key]}
                        <Input
                          required={key === "title"}
                          type={key === "date" ? "date" : "text"}
                          maxLength={200}
                          value={row[key]}
                          onChange={(e) =>
                            edit({ ...row, [key]: e.target.value })
                          }
                        />
                      </label>
                    ))}
                    <label className="grid gap-2 text-sm">
                      Kerítéstípus
                      <select
                        className="rounded-md border p-2"
                        value={row.fenceType}
                        onChange={(e) =>
                          edit({ ...row, fenceType: e.target.value })
                        }
                      >
                        <option value="">Nincs megadva</option>
                        {data.types.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm">
                      Márka
                      <select
                        className="rounded-md border p-2"
                        value={row.brandId ?? ""}
                        onChange={(e) =>
                          edit({
                            ...row,
                            brandId: e.target.value,
                            brand:
                              data.brands.find((b) => b.id === e.target.value)
                                ?.name ?? "",
                          })
                        }
                      >
                        <option value="">Nincs megadva</option>
                        {data.brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm min-w-0">
                      Feltöltés a tesztprojektbe · JPG, PNG, WebP · 8 MB
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="max-w-full"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) upload(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    <details className="md:col-span-2">
                      <summary className="cursor-pointer font-semibold">
                        Képválasztás a médiatárból ({data.images.length})
                      </summary>
                      <Input
                        className="my-3"
                        aria-label="Kép keresése"
                        placeholder="Keresés fájlnév alapján"
                        value={mediaQuery}
                        onChange={(e) => setMediaQuery(e.target.value)}
                      />
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 max-h-72 overflow-auto p-1">
                        {data.images
                          .filter((i) =>
                            i.name
                              .toLowerCase()
                              .includes(mediaQuery.toLowerCase()),
                          )
                          .map((i) => (
                            <button
                              className="p-1 aria-pressed:ring-2 ring-emerald-700"
                              key={i.id}
                              type="button"
                              aria-pressed={i.url === row.image}
                              onClick={() => edit({ ...row, image: i.url })}
                            >
                              <img
                                className="w-full aspect-square object-cover rounded"
                                alt={i.name}
                                loading="lazy"
                                src={i.url + "?w=200&h=200&fit=crop"}
                              />
                            </button>
                          ))}
                      </div>
                    </details>
                    {row.image && (
                      <button
                        type="button"
                        onClick={() => edit({ ...row, image: "" })}
                      >
                        Kép leválasztása
                      </button>
                    )}
                  </section>
                  <div className="flex flex-wrap gap-3">
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => open()}
                    >
                      <ArrowLeft size={16} />
                      Mégse
                    </button>
                    {row.revision > 0 && (
                      <button
                        disabled={busy}
                        type="button"
                        onClick={() => save(row, true)}
                      >
                        Piszkozat elvetése
                      </button>
                    )}
                    <button disabled={busy} className="ml-auto">
                      Helyi piszkozat mentése
                    </button>
                    <button
                      type="button"
                      className={data.draftMode ? "" : "primary"}
                      onClick={() => {
                        if (!row.title.trim()) {
                          setMessage("Adj meg címet.");
                          scrollTo(0, 0);
                          return;
                        }
                        send(
                          row,
                          "save",
                          data.draftMode
                            ? "Mentés a DatoCMS-be"
                            : "Mentés és azonnali publikálás",
                        );
                      }}
                    >
                      {data.draftMode
                        ? "Mentés a DatoCMS-be"
                        : "Mentés és publikálás"}
                    </button>
                    {data.draftMode && (!unchanged || row.revision > 0) && (
                      <button
                        type="button"
                        className="primary"
                        disabled={!row.title.trim()}
                        onClick={() =>
                          send(row, "savePublish", "Mentés és publikálás")
                        }
                      >
                        Mentés és publikálás
                      </button>
                    )}
                  </div>
                  {row.version && !row.revision && (
                    <div className="mt-6 flex gap-2 flex-wrap">
                      {data.draftMode && row.cmsStatus !== "published" && (
                        <button
                          type="button"
                          disabled={!unchanged}
                          onClick={() =>
                            send(row, "publish", "Mentett változat publikálása")
                          }
                        >
                          Publikálás
                        </button>
                      )}
                      {data.draftMode && row.published && (
                        <button
                          type="button"
                          disabled={!unchanged}
                          onClick={() =>
                            send(row, "unpublish", "Publikálás visszavonása")
                          }
                        >
                          Publikálás visszavonása
                        </button>
                      )}
                      <button
                        type="button"
                        className="text-red-800"
                        disabled={!unchanged}
                        onClick={() =>
                          send(row, "delete", "A referencia végleges törlése")
                        }
                      >
                        Referencia törlése
                      </button>
                    </div>
                  )}
                </fieldset>
              </form>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h1>Referenciamunkák</h1>
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() =>
                      open({
                        ...empty,
                        id: crypto.randomUUID(),
                        revision: 0,
                        published: false,
                      })
                    }
                  >
                    <Plus size={18} />
                    Új referencia
                  </button>
                </div>
                <div className="flex gap-3 items-center my-5">
                  <Search size={18} />
                  <Input
                    className="max-w-sm bg-white"
                    aria-label="Keresés"
                    placeholder="Cím, márka vagy típus"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <span className="ml-auto text-sm whitespace-nowrap">
                    {visible.length} találat
                  </span>
                </div>
                <section className="divide-y divide-stone-100 rounded-xl bg-white">
                  {visible.map((item) => (
                    <button
                      key={item.id}
                      disabled={busy}
                      className="w-full border-0 justify-start text-left flex-wrap px-4 py-4 hover:bg-emerald-50"
                      onClick={() => open(item)}
                    >
                      {item.image ? (
                        <img
                          className="w-20 h-16 object-cover rounded-md"
                          src={item.image}
                          alt=""
                        />
                      ) : (
                        <Image size={32} />
                      )}
                      <span className="flex-1 min-w-32">
                        {item.title || item.name}
                        <small className="block text-stone-500 mt-1">
                          {[item.brand, item.fenceType, item.date]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                      </span>
                      <span
                        className={
                          item.revision ? "text-amber-800" : "text-emerald-800"
                        }
                      >
                        {item.revision
                          ? "Helyi piszkozat"
                          : item.cmsStatus === "updated"
                            ? "Módosított"
                            : item.published
                              ? "Publikált"
                              : "CMS-piszkozat"}
                      </span>
                      <Pencil size={16} />
                    </button>
                  ))}
                  {!visible.length && (
                    <p className="p-8">Nincs megjeleníthető referencia.</p>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </main>
    </>
  );
}

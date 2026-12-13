import { useEffect, useState } from "react";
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
import { empty, type Row, type Fields } from "../shared";
import "./style.css";

const endpoint = "/api/admin/references";
const labels: Record<keyof Fields, string> = {
  title: "Megjelenő cím",
  name: "Belső név",
  date: "Kivitelezés dátuma",
  fenceType: "Kerítéstípus",
  brand: "Márka",
  image: "DatoCMS-kép URL-je",
};
type Data = { rows: Row[]; email: string };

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
  const [data, setData] = useState<Data>();
  const [status, setStatus] = useState("loading");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [row, edit] = useState<Row>();
  const [busy, setBusy] = useState(false);

  async function load() {
    const res = await fetch(endpoint);
    if (!res.ok) {
      setData(undefined);
      const error = ((await res.json()) as { error: string }).error;
      setStatus(error);
      return;
    }
    setData((await res.json()) as Data);
    setStatus("ready");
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
      setMessage(discard ? "Piszkozat elvetve." : "Piszkozat mentve.");
      setQuery("");
      await load();
    } catch {
      setMessage("Kapcsolati hiba. Frissítés után ellenőrizd a mentést.");
    } finally {
      setBusy(false);
    }
  }
  const visible = data.rows.filter((item) =>
    [item.title, item.name, item.brand, item.fenceType]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  function open(item?: Row) {
    edit(item);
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
        <p className="eyebrow">Weboldal / Referenciák</p>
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
            <h1>
              {row.published || row.revision
                ? "Referencia szerkesztése"
                : "Új referencia"}
            </h1>
            <p>
              Csak a piszkozat változik. A mentés nem publikál az éles oldalra.
            </p>
            <section className="my-6 grid gap-6 rounded-xl bg-white p-6 md:grid-cols-2">
              {row.image.startsWith("https://www.datocms-assets.com/") && (
                <img
                  className="w-full rounded-lg max-h-72 object-cover md:col-span-2"
                  src={row.image}
                  alt={row.title}
                />
              )}
              {(Object.keys(labels) as (keyof Fields)[]).map((key) => (
                <label key={key} className="grid gap-2 text-sm font-medium">
                  {labels[key]}
                  <Input
                    required={key === "title"}
                    type={
                      key === "date" ? "date" : key === "image" ? "url" : "text"
                    }
                    maxLength={key === "image" ? 2048 : 200}
                    value={row[key]}
                    onChange={(e) => edit({ ...row, [key]: e.target.value })}
                  />
                </label>
              ))}
            </section>
            <div className="flex flex-wrap gap-3">
              <button disabled={busy} type="button" onClick={() => open()}>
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
              <button disabled={busy} className="primary ml-auto">
                Piszkozat mentése
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1>Referenciamunkák</h1>
              <button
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
                    {item.revision ? "Piszkozat" : "Publikált"}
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
      </main>
    </>
  );
}

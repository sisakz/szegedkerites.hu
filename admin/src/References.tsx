import {adminImage} from "../catalog";
import { useState } from "react";
import {
  Badge,
  StatusFilter,
  SearchBox,
  Picture,
  type Library,
} from "./common";
import { useDirty, discard, ask } from "./dialogs";
import { Plus, Pencil, Image, ArrowLeft } from "lucide-react";
import { searchKey } from "../catalog";
import { Input } from "./input";
import { empty, type Row, type Fields, type Media } from "../shared";
import "./style.css";

const endpoint = "/api/admin/references";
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

  brands: { id: string; name: string }[];
  images: Media[];
  types: string[];
  draftMode: boolean;
};

export default function References({
  data,
  load,
  report,
  target,
  ...library
}: Library & {
  data: Data;
  load: () => Promise<Data>;
  report: (v: boolean) => void;
  target: string;
}) {
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [row, edit] = useState<Row | undefined>(() =>
    target === "new"
      ? { ...empty, id: crypto.randomUUID(), revision: 0, published: false }
      : data.rows.find((r) => r.id === target),
  );
  const [busy, setBusy] = useState(false);
  async function save(item: Row, discard = false) {
    if (
      discard &&
      !(await ask(
        "Elveted a piszkozatot?",
        "A publikált tartalom változatlan marad.",
        "Elvetés",
        true,
      ))
    )
      return;
    setBusy(true);
    scrollTo(0, 0);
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
          : "Csak a helyi piszkozatot mentettük. A publikált változat nem változott.",
      );
      setQuery("");
      filter("");
      await load();
    } catch {
      setMessage("Kapcsolati hiba. Frissítés után ellenőrizd a mentést.");
    } finally {
      setBusy(false);
    }
  }
  async function send(item: Row, action: string, label: string) {
    if (
      !(await ask(
        label + " a tesztprojektben?",
        item.title,
        label,
        action === "delete",
      ))
    )
      return;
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
      filter("");
      setQuery("");
      const refresh = async () =>
        (await load())?.rows.find((r) => r.id === result.id);
      let saved = await refresh();
      if (result.retained || saved?.revision) {
        setMessage(
          "A mentés után helyi piszkozat maradt. Ellenőrizd a változatokat.",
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
              "A mentés sikerült, a publikálás nem. Nyisd meg újra a szerveroldali piszkozatot.",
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
        setMessage("Piszkozat mentve. A publikálás külön lépés.");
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
      setMessage("Ellenőrizd a mentett változatot az újrapróbálás előtt.");
      scrollTo(0, 0);
    } finally {
      setBusy(false);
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

  const [status, filter] = useState("");
  const state = (r: Row) =>
    r.revision
      ? "local"
      : (r.cmsStatus ?? (r.published ? "published" : "draft"));
  const changed =
    !!row &&
    (original
      ? !unchanged
      : Object.keys(empty).some((k) => row[k as keyof Fields]));
  useDirty(changed || busy, report);
  const visible = data.rows.filter(
    (i) =>
      (!status || state(i) === status || (status === "missing" && !i.image)) &&
      searchKey([i.title, i.name, i.brand, i.fenceType].join(" ")).includes(
        searchKey(query),
      ),
  );
  function open(item?: Row) {
    edit(item);
    setMessage("");
    scrollTo(0, 0);
  }
  return (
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
            {original && <Badge state={state(original)} />}
            {row.legacyChanges && (
              <p className="note break-words">
                Korábbi helyi piszkozat. Mentés előtt ellenőrizd az eltéréseket
                a mentett változathoz képest. {row.legacyChanges.join(" · ")}
              </p>
            )}
            <p>
              A helyi piszkozat csak az adminban látszik.{" "}
              {data.draftMode
                ? "A mentett változatot külön publikálhatod."
                : "A mentés azonnal publikál a tesztprojektben."}
            </p>
            <section className="my-6 grid gap-6 rounded-xl bg-white p-6 md:grid-cols-2">
              {(["title", "name", "date"] as const).map((key) => (
                <label key={key} className="grid gap-2 text-sm font-medium">
                  {labels[key]}
                  <Input
                    required={key === "title"}
                    type={key === "date" ? "date" : "text"}
                    maxLength={200}
                    value={row[key]}
                    onChange={(e) => edit({ ...row, [key]: e.target.value })}
                  />
                </label>
              ))}
              <label className="grid gap-2 text-sm">
                Kerítéstípus
                <select
                  className="rounded-md border p-2"
                  value={row.fenceType}
                  onChange={(e) => edit({ ...row, fenceType: e.target.value })}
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
              <Picture
                library={library}
                value={row.image}
                pick={(m) => edit({ ...row, image: m?.url ?? "" })}
              />
            </section>
            <div className="actions">
              <button
                disabled={busy}
                type="button"
                onClick={async () => {
                  if (!changed || (await discard())) open();
                }}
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
              <button disabled={busy || !changed} className="ml-auto">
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
                      ? "Mentés piszkozatként"
                      : "Mentés és azonnali publikálás",
                  );
                }}
              >
                {data.draftMode
                  ? "Mentés piszkozatként"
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
          <div className="intro">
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
          <div className="toolbar">
            <SearchBox
              placeholder="Cím, márka vagy típus"
              value={query}
              set={setQuery}
            />
            <StatusFilter images value={status} set={filter} />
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
                    src={adminImage(item.image)}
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
                <Badge state={state(item)} />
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
  );
}

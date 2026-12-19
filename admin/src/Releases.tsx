import { useEffect, useState } from "react";
import type { Catalog } from "../catalog";
import { catalogDigest, previewCatalog, type Release } from "../preview";
import { api, ask } from "./dialogs";

const url = "/api/admin/releases";
const sharing = "/api/admin/sharing";
const date = (value: string) => new Date(value).toLocaleString("hu-HU", {
  dateStyle: "medium", timeStyle: "short",
});

export default function Releases({ catalog, refresh }: {
  catalog: Catalog;
  refresh: () => Promise<Catalog>;
}) {
  const [rows, setRows] = useState<Release[]>([]);
  const [shared, setShared] = useState<number | null>(null);
  const [digest, setDigest] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [retry, reload] = useState(0);
  const head = rows[0];
  const total = catalog.products.filter(p => p.state === "ready").length;
  useEffect(() => {
    let active = true;
    setDigest("");
    setError("");
    setNotice("");
    Promise.all([api<Release[]>(url), catalogDigest(previewCatalog(catalog)), api<{revision:number|null}>(sharing)])
      .then(([history, hash, visibility]) => {
        if (active) {
          setShared(visibility.revision);
          setRows(history);
          setDigest(hash);
        }
      })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [catalog, retry]);

  const visible = !!head?.digest && shared === head.revision;
  async function toggleSharing() {
    if (!await ask(
      visible ? "Leállítod a nyilvános megosztást?" : "Nyilvánosan megosztod a v" + head.revision + " kiadást?",
      visible ? "A katalógus és a saját képek nyilvános elérése megszűnik. A letöltött példányok megmaradhatnak."
        : head.total + " termék, minden kategória, a képek és dokumentumhivatkozások bejelentkezés nélkül elérhetők lesznek a DEV címen. Ellenőrizd a szövegeket és a dokumentumokat is.",
      visible ? "Megosztás leállítása" : "Nyilvános megosztás", true,
    )) return;
    setBusy(true);
    setNotice("");
    try {
      const state = await api<{revision:number|null}>(sharing,{revision:head.revision,share:!visible});
      setShared(state.revision);
      setNotice(state.revision ? "A kiadás nyilvánosan elérhető." : "A megosztás leállt.");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function change(action: "publish" | "withdraw" | "restore", source?: Release) {
    const withdraw = action === "withdraw";
    const label = withdraw ? "Visszavonás" : source ? "Visszaállítás" : "Kiadás";
    const question = withdraw
      ? "Visszavonod az aktív DEV kiadást?"
      : source ? "Visszaállítod a(z) " + source.revision + ". verziót új kiadásként?"
      : "Kiadod a teljes DEV katalógust?";
    const message = withdraw
      ? "A kiadás megmarad az előzményekben. A szerkesztett termékek változatlanok maradnak."
      : (source?.total ?? total) + " termék kerül a tesztkiadásba, partnerárak nélkül. A szűrők és a keresés nem korlátozzák a kiadást. Az éles oldal változatlan marad.";
    if (!(await ask(question, message + (visible ? " A nyilvános megosztás megszűnik." : ""), label, withdraw))) return;
    setBusy(true);
    setNotice("");
    try {
      const history = await api<Release[]>(url, {
        revision: head?.revision ?? 0, digest, action, source: source?.revision,
      });
      setRows(history);
      setShared(null);
      setNotice(withdraw ? "A DEV kiadás visszavonva." : "A DEV kiadás elkészült.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const locked = busy || !digest || !!error;
  return <section className="release-box" aria-label="DEV kiadások" aria-busy={busy}>
    {error ? <div className="notice error" role="alert">
      {error} <button disabled={busy} onClick={async () => {
        setBusy(true);
        try { await refresh(); reload(n => n + 1); }
        catch (e) { setError((e as Error).message); }
        finally { setBusy(false); }
      }}>Adatok újratöltése</button>
    </div> : !digest ? <span role="status">Kiadások betöltése…</span> : <>
      <div className="panel-head">
        <div>
          <strong>{head?.digest
            ? "Aktív DEV kiadás · v" + head.revision + " · " + head.total + " termék"
            : "Nincs aktív DEV kiadás"}</strong>
          <div className="release-note">{!total ? "A kiadáshoz legalább egy kész termék szükséges."
            : head?.digest === digest ? "Az előnézet megegyezik az aktív kiadással."
            : total + " kész termék · Az új kiadás kezdetben privát."}</div>
        </div>
        <div className="actions">
          {head?.digest && <button disabled={locked} onClick={() => change("withdraw")}>Visszavonás</button>}
          <button className="primary" disabled={locked || !total || head?.digest === digest}
            onClick={() => change("publish")}>DEV kiadás készítése</button>
        </div>
      </div>
      {head?.digest && <div className="panel-head release-note">
        {visible ? <a href="/katalogus/" target="_blank" rel="noreferrer">Nyilvános katalógus megnyitása</a>
          : <span>Privát kiadás · Csak az adminban látható</span>}
        <button disabled={locked} onClick={toggleSharing}>
          {visible ? "Megosztás leállítása" : "Nyilvános megosztás"}
        </button>
      </div>}
      <div role="status">{busy ? "Mentés…" : notice}</div>
      {!!rows.length && <details>
        <summary>Kiadási előzmények ({rows.length})</summary>
        {rows.map(row => <div key={row.revision} className="panel-head">
          <span>v{row.revision} · {date(row.created)} · {row.digest ? row.total + " termék" : "Visszavonva"}
            {row.source ? " · v" + row.source + " alapján" : ""}</span>
          {row.digest && row.digest !== head.digest && <button disabled={locked}
            onClick={() => change("restore", row)}>v{row.revision} visszaállítása</button>}
        </div>)}
      </details>}
    </>}
  </section>;
}

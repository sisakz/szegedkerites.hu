import { useEffect, useState } from "react";
import type { Catalog } from "../catalog";
import { catalogDigest, previewCatalog, type Release } from "../preview";
import { api, ask } from "./dialogs";

const url = "/api/admin/releases";
const date = (value: string) => new Date(value).toLocaleString("hu-HU", {
  dateStyle: "medium", timeStyle: "short",
});

export default function Releases({ catalog, refresh }: {
  catalog: Catalog;
  refresh: () => Promise<Catalog>;
}) {
  const [rows, setRows] = useState<Release[]>([]);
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
    Promise.all([api<Release[]>(url), catalogDigest(previewCatalog(catalog))])
      .then(([history, hash]) => {
        if (active) {
          setRows(history);
          setDigest(hash);
        }
      })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [catalog, retry]);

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
    if (!(await ask(question, message, label, withdraw))) return;
    setBusy(true);
    setNotice("");
    try {
      const history = await api<Release[]>(url, {
        revision: head?.revision ?? 0, digest, action, source: source?.revision,
      });
      setRows(history);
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
            : total + " kész termék · Csak az adminban lesz elérhető."}</div>
        </div>
        <div className="actions">
          {head?.digest && <button disabled={locked} onClick={() => change("withdraw")}>Visszavonás</button>}
          <button className="primary" disabled={locked || !total || head?.digest === digest}
            onClick={() => change("publish")}>DEV kiadás készítése</button>
        </div>
      </div>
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

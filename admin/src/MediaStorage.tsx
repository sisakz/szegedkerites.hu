import { useEffect, useState } from "react";
import { api } from "./dialogs";

type Status = {enabled:boolean; total:number; pending:number};
const url = "/api/admin/media-storage";

export default function MediaStorage({count}:{count:number}) {
  const [status,setStatus] = useState<Status>();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  useEffect(()=>{
    let active=true;
    api<Status>(url).then(s=>{if(active)setStatus(s)}).catch(()=>{if(active)setStatus(undefined)});
    return ()=>{active=false};
  },[count]);
  async function migrate(){
    if(!status?.enabled || busy)return;
    setBusy(true);
    setError("");
    let remaining=status.pending;
    try {
      while(remaining>0){
        const result=await api<Status>(url,{action:"copy"});
        setStatus(result);
        if(result.pending>=remaining)throw Error("Nem csökkent a várakozó képek száma.");
        remaining=result.pending;
      }
    } catch(e) {
      setError((e as Error).message+" A másolás folytatható.");
    } finally {setBusy(false)}
  }
  if(!status?.enabled)return null;
  return <section className="my-4 rounded-xl bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <strong>Cloudflare R2 · {status.total-status.pending} / {status.total} kép</strong>
      {status.pending>0 && <button className="primary" disabled={busy} onClick={migrate}>
        {busy?"Másolás…":error?"Másolás folytatása":"D1-képek átmásolása R2-be"}
      </button>}
    </div>
    {status.pending>0 && <>
      <progress className="w-full" aria-label="R2-be másolt képek" max={status.total} value={status.total-status.pending}/>
      <p>A másolás alatt maradj ezen az oldalon. A D1-példányok megmaradnak.</p>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}

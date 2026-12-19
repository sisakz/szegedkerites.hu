import { useEffect, useState } from "react";
import { ShieldCheck, UserPlus, UserMinus } from "lucide-react";
import { api, ask } from "./dialogs";

const roles = { editor:"Szerkesztő", admin:"Adminisztrátor" };
type Role = keyof typeof roles;
type Member = {email:string; role:Role; version:string|null; lastLogin:number|null};
const url="/api/admin/users";
const date = new Intl.DateTimeFormat("hu-HU",{dateStyle:"medium",timeStyle:"short",timeZone:"Europe/Budapest"});
const options=Object.entries(roles).map(([key,title])=><option key={key} value={key}>{title}</option>);

export default function Members({email}:{email:string}) {
  const [rows,setRows]=useState<Member[]>();
  const [address,setAddress]=useState("");
  const [role,setRole]=useState<Role>("editor");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  useEffect(()=>{
    let active=true;
    api<Member[]>(url).then(list=>{if(active)setRows(list)}).catch(e=>{if(active)setError(e.message)});
    return ()=>{active=false};
  },[]);
  async function save(action:"add"|"change"|"revoke",target:string,next?:Role,version?:string|null){
    const revoke=action==="revoke";
    if(busy || !target)return;
    const label=revoke?"Hozzáférés visszavonása":action==="add"?"Hozzáférés megadása":"Szerepkör módosítása";
    if(!await ask(label+"?",target+" · "+(revoke?"Az aktív munkamenetek is megszűnnek.":roles[next!]+(next==="admin"?" – mások hozzáférését is kezelheti.":" – tartalmat szerkeszthet és publikálhat.")),label,revoke))return;
    setBusy(true);setError("");setMessage("");
    try {
      setRows(await api<Member[]>(url,{action,email:target,role:next,version}));
      if(action==="add"){setAddress("");setRole("editor")}
      setMessage(target+" – "+(revoke?"hozzáférés visszavonva.":roles[next!]+" jogosultság mentve."));
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  return <section className="space-y-5">
    <h1>Felhasználók</h1>
    <form className="rounded-xl bg-white p-5 space-y-3" onSubmit={e=>{e.preventDefault();void save("add",address.trim().toLowerCase(),role)}}>
      <h2 className="font-semibold">Új hozzáférés</h2>
      <div className="flex flex-wrap gap-3 items-end">
        <label className="grid gap-1 grow min-w-0 text-sm">Google-fiók e-mail-címe
          <input className="border rounded-lg p-3 min-w-0" type="email" placeholder="nev@ceg.hu" required maxLength={254} value={address} disabled={busy} onChange={e=>setAddress(e.target.value)}/>
        </label>
        <label className="grid gap-1 text-sm">Szerepkör
          <select className="border rounded-lg p-3" value={role} disabled={busy} onChange={e=>setRole(e.target.value as Role)}>{options}</select>
        </label>
        <button className="primary" disabled={!rows || busy || !address.trim()}><UserPlus size={18}/>Hozzáadás</button>
      </div>
      <p className="text-sm text-slate-600">A szerkesztő tartalmat kezelhet és publikálhat. Az adminisztrátor a hozzáféréseket és a tárhelymigrációt is kezeli.</p>
      <p className="text-sm text-slate-600">A belépés azonnal elérhető a megadott Google-fiókkal. Meghívó e-mailt nem küldünk.</p>
    </form>
    {error && <p role="alert" className="text-red-800">{error} <button onClick={()=>location.reload()}>Újratöltés</button></p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3">{message}</p>}
    {!rows && !error && <p>Betöltés…</p>}
    {rows && <div>
      <h2 className="font-semibold mb-3">Hozzáféréssel rendelkezők ({rows.length})</h2>
      <ul className="divide-y divide-slate-200 rounded-xl bg-white">
        {rows.map(m=>{
          const self=m.email===email.toLowerCase();
          return <li key={m.email} className="flex flex-wrap gap-4 items-center p-5">
            <div className="min-w-0 grow">
              <strong className="break-all">{m.email}</strong>{self && " (te)"}
              <div className="text-sm text-slate-600 mt-1">Utolsó belépés · {m.lastLogin?date.format(m.lastLogin):"Nincs rögzített belépés"}</div>
            </div>
            {!m.version || self ? <span className="flex gap-2 items-center text-sm"><ShieldCheck size={18}/>{roles[m.role]}{!m.version && " · Védett"}</span> : <>
              <select aria-label={m.email+" szerepköre"} className="border rounded-lg p-2" value={m.role} disabled={busy} onChange={e=>void save("change",m.email,e.target.value as Role,m.version)}>{options}</select>
              <button disabled={busy} aria-label={m.email+" hozzáférésének visszavonása"} onClick={()=>void save("revoke",m.email,undefined,m.version)}><UserMinus size={17}/>Visszavonás</button>
            </>}
          </li>;
        })}
      </ul>
      <p className="mt-3 text-sm text-slate-600">A védett adminisztrátorokat a Cloudflare beállításaiban lehet módosítani.</p>
    </div>}
  </section>;
}

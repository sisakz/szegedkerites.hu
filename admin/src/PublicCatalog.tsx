import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Fence, Search, X, FileText, ArrowUpRight } from "lucide-react";
import { searchKey } from "../catalog";
import type { previewCatalog, PreviewItem } from "../preview";
import "./public-catalog.css";

type Data = ReturnType<typeof previewCatalog>;

function Details({ product, close }: { product: PreviewItem; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} onClose={close} aria-labelledby="product-name">
    <button className="close" aria-label="Bezárás" onClick={() => ref.current?.close()}><X /></button>
    <img src={product.image} alt={product.name} />
    <article>
      <h2 id="product-name">{product.name}</h2>
      <p>{product.description}</p>
      <h3>Változatok · {product.unit}</h3>
      {product.variants.map(v => <div className="variant" key={v.sku}>
        <strong>{v.sku}</strong> {[v.size,v.color,v.detail].filter(Boolean).join(" · ")}
      </div>)}
      {product.documents.map((doc,i) => <a key={i} href={doc.url} target="_blank" rel="noreferrer">
        <FileText size={18}/>{doc.name}<ArrowUpRight size={16}/>
      </a>)}
    </article>
  </dialog>;
}

function Catalog({ data }: { data: Data }) {
  const [category, select] = useState("");
  const [query, search] = useState("");
  const [product, open] = useState<PreviewItem>();
  const names = new Map(data.categories.map(c => [c.id,c.name]));
  const contains = (id: string, key: string) =>
    !key || id === key || data.categories.some(c => c.id === id && c.parent === key);
  const used = data.categories.filter(c => data.products.some(p => contains(p.category,c.id)));
  const ordered = used.filter(c => !c.parent).flatMap(c => [c,...used.filter(k => k.parent === c.id)]);
  const needle = searchKey(query.trim());
  const matches = data.products.filter(p => contains(p.category,category) &&
    searchKey([p.name,p.description,names.get(p.category),
      ...p.variants.flatMap(v => [v.sku,v.size,v.color,v.detail])].join(" ")).includes(needle));
  return <>
    <div className="controls">
      <label><Search size={20}/><input aria-label="Termékkeresés" type="search" value={query}
        onChange={e => search(e.target.value)} placeholder="Termék, méret vagy cikkszám" /></label>
      <select aria-label="Kategória" value={category} onChange={e => select(e.target.value)}>
        <option value="">Minden kategória</option>
        {ordered.map(c => <option key={c.id} value={c.id}>{c.parent ? "↳ " : ""}{c.name}</option>)}
      </select>
    </div>
    <p role="status">{matches.length} termék</p>
    {!matches.length && <button onClick={() => { search(""); select(""); }}>Szűrők törlése</button>}
    {ordered.map(c => {
      const items = matches.filter(p => p.category === c.id);
      if (!items.length) return null;
      return <section key={c.id}>
        <h2>{c.image && <img src={c.image} alt="" loading="lazy"/>}
          {c.parent && <small>{names.get(c.parent)} / </small>}{c.name}</h2>
        <div className="cards">{items.map(p =>
          <button key={p.id} onClick={() => open(p)} aria-haspopup="dialog">
            <img src={p.image} alt="" loading="lazy"/>
            <strong>{p.name}</strong>
            <span>{p.variants.length === 1 && p.variants[0].size && !p.name.includes(p.variants[0].size)
              ? p.variants[0].size : p.variants.length === 1 ? p.variants[0].sku : p.variants.length + " változat"} <ArrowUpRight size={18}/></span>
          </button>)}</div>
      </section>;
    })}
    {product && <Details product={product} close={() => open(undefined)} />}
  </>;
}

function Page() {
  const [data, setData] = useState<Data>();
  const [status, setStatus] = useState("A katalógus betöltése…");
  useEffect(() => {
    fetch("/api/catalog/current", { credentials:"omit", cache:"no-store" })
      .then(async r => {
        if (r.status === 404) return setStatus("Jelenleg nincs nyilvánosan megosztott katalógus.");
        if (!r.ok) throw Error();
        setData(await r.json());
      }).catch(() => setStatus("A katalógus most nem érhető el. Próbáld újra később."));
  }, []);
  return <main>
    <header><Fence size={32}/> Szegedkerítés <small>DEV</small></header>
    <h1>Termékkatalógus</h1>
    {data ? <Catalog data={data}/> : <p role="status">{status}</p>}
  </main>;
}

createRoot(document.getElementById("root")!).render(<Page/>);

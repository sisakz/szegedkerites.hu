import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Search,
  X,
  ImagePlus,
  Trash2,
  Upload,
  Check,
  Image,
  ZoomIn,
  ArrowRight,
} from "lucide-react";
import { uploadImage } from "./upload";
import { adminImage } from "../catalog";
import type { Media } from "../shared";
import { searchKey } from "../catalog";
import { Input } from "./input";
import { ask } from "./dialogs";

export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    el.querySelector<HTMLInputElement>(
      'input[type="search"],input:not([type])',
    )?.focus();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? "wide" : ""}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
    >
      <header className="dialog-head">
        <h2>{title}</h2>
        <button
          className="icon-btn"
          type="button"
          aria-label="Bezárás"
          onClick={close}
        >
          <X size={19} />
        </button>
      </header>
      <div className="dialog-body">{children}</div>
    </dialog>
  );
}
export function SearchBox({
  value,
  set,
  placeholder,
}: {
  value: string;
  set: (s: string) => void;
  placeholder: string;
}) {
  return (
    <div className="searchbox">
      <Search size={17} />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  );
}
export function Back({
  children,
  click,
}: {
  children: ReactNode;
  click: () => void;
}) {
  return (
    <button type="button" className="back" onClick={click}>
      <ArrowLeft size={16} />
      {children}
    </button>
  );
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty panel">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function Badge({ state }: { state: string }) {
  const text: Record<string, string> = {
    published: "Publikált",
    updated: "Módosított",
    local: "Helyi piszkozat",
    draft: "Szerveroldali piszkozat",
    ready: "Kész",
    archived: "Archivált",
    product: "Piszkozat",
  };
  return <span className={"badge " + state}>{text[state] ?? state}</span>;
}
export function Notice({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      className={"notice" + (error ? " error" : "")}
      role={error ? "alert" : "status"}
    >
      {children}
    </div>
  );
}
export type Library = {
  catalogMedia?: boolean;
  unavailable?: boolean;
  images: Media[];
  onUpload: (m: Media) => void;
};
export function MediaBrowser({
  catalogMedia,
  images,
  onUpload,
  onPick,
  selected,
  report,
}: {
  report?: (b: boolean) => void;
  onPick?: (m: Media) => void;
  selected?: string;
} & Library) {
  const [query, search] = useState(""),
    [busy, setBusy] = useState(false),
    [error, fail] = useState(""),
    [preview, show] = useState<Media>(),
    [drag, hover] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const [progress, info] = useState("");
  const [retry, remember] = useState<File[]>([]);
  const active = useRef(false);
  const stop = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      stop.current = true;
    };
  }, []);
  async function upload(files: File[]) {
    if (!files.length || busy) return;
    fail("");
    info("");
    remember([]);
    const max = onPick ? 1 : 12;
    if (files.length > max) {
      fail("Egyszerre legfeljebb " + max + " képet válassz.");
      return;
    }
    if (
      files.length > 1 &&
      !(await ask(
        "Feltöltés a tesztprojektbe?",
        files.length +
          " fájl kerül a médiatárba. A fájlok egyenként töltődnek fel.",
        "Feltöltés",
      ))
    )
      return;
    if (!active.current) return;
    stop.current = false;
    setBusy(true);
    report?.(true);
    const failed: File[] = [],
      errors: string[] = [];
    let completed = 0;
    try {
      for (const [i, file] of files.entries()) {
        if (stop.current) break;
        info(i + 1 + " / " + files.length + " · " + file.name);
        try {
          const img = await uploadImage(file, catalogMedia);
          onUpload(img);
          if (!active.current) return;
          completed++;
          search("");
          if (onPick) onPick(img);
          else if (files.length === 1 && files !== retry) show(img);
        } catch (e) {
          failed.push(file);
          errors.push(file.name + " – " + (e as Error).message);
        }
      }
      remember(failed);
      fail(errors.join(" · "));
      info(
        (stop.current ? "Leállítva. " : "") +
          completed +
          " / " +
          files.length +
          " kép feltöltve.",
      );
    } finally {
      setBusy(false);
      if (active.current) report?.(false);
    }
  }
  const list = images.filter((i) =>
    searchKey(i.name).includes(searchKey(query)),
  );
  return (
    <>
      <div className="toolbar">
        <SearchBox
          placeholder="Keresés fájlnév alapján"
          value={query}
          set={search}
        />
        <small>{list.length} kép</small>
      </div>
      <input
        hidden
        ref={ref}
        type="file"
        multiple={!onPick}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          void upload(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <button
        type="button"
        className={"drop" + (drag ? " over" : "")}
        disabled={busy}
        onDragOver={(e) => {
          e.preventDefault();
          hover(true);
        }}
        onDragLeave={() => hover(false)}
        onDrop={(e) => {
          e.preventDefault();
          hover(false);
          void upload(Array.from(e.dataTransfer.files));
        }}
        onClick={() => ref.current?.click()}
      >
        <Upload size={19} />
        {busy ? "Feltöltés…" : "Kép feltöltése"}{" "}
        {catalogMedia && <small>Cloudflare · automatikus tömörítés</small>}
        <small>
          Húzd ide vagy tallózz · JPG, PNG, WebP · 8 MB/kép{" "}
          {!onPick && " · max. 12 kép"}
        </small>
      </button>
      {progress && (
        <Notice>
          {progress}{" "}
          {busy && !onPick && (
            <button
              type="button"
              onClick={() => {
                stop.current = true;
                info("Az aktuális kép után leáll a feltöltés.");
              }}
            >
              Leállítás
            </button>
          )}
        </Notice>
      )}
      {error && (
        <Notice error>
          {error}{" "}
          {!!retry.length && (
            <button type="button" onClick={() => upload(retry)}>
              Újra ({retry.length})
            </button>
          )}
        </Notice>
      )}
      {!list.length ? (
        <Empty
          title="Nincs találat"
          description="Keress másik fájlnevet, vagy tölts fel képet."
        />
      ) : (
        <div className="photo-grid">
          {list.map((i) => (
            <button
              type="button"
              key={i.id}
              disabled={busy}
              title={i.name}
              aria-pressed={i.url === selected}
              onClick={() => (onPick ? onPick(i) : show(i))}
            >
              <img
                loading="lazy"
                src={adminImage(i.url) + "?w=360&h=240&fit=crop"}
                alt=""
              />
              <span>{i.name}</span>
              {i.url === selected ? (
                <Check size={18} />
              ) : (
                !onPick && <ZoomIn size={18} />
              )}
            </button>
          ))}
        </div>
      )}
      {preview && (
        <Dialog title="Kép előnézete" wide close={() => show(undefined)}>
          <img
            className="max-h-[58vh] mx-auto object-contain"
            src={adminImage(preview.url)}
            alt={preview.name}
          />
          <div className="toolbar">
            <span className="break-all">{preview.name}</span>
            <a href={adminImage(preview.url)} target="_blank" rel="noreferrer">
              Eredeti megnyitása <ArrowRight size={16} />
            </a>
          </div>
        </Dialog>
      )}
    </>
  );
}
export function Picture({
  library,
  value,
  pick,
  label = "Kép",
}: {
  library: Library;
  value: string;
  pick: (m?: Media) => void;
  label?: string;
}) {
  const [show, set] = useState(false);
  const [uploading, lock] = useState(false);
  return (
    <div className="picture">
      <strong>{label}</strong>
      {value ? (
        <img src={adminImage(value) + "?w=760"} alt={label} />
      ) : (
        <div className="noimage">
          <Image size={34} strokeWidth={1.4} />
          Nincs kiválasztott kép
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={library.unavailable}
          onClick={() => set(true)}
        >
          <ImagePlus size={16} />
          {value ? "Kép cseréje" : "Kép kiválasztása"}
        </button>
        {value && (
          <button
            type="button"
            className="icon-btn danger"
            title="Kép leválasztása"
            aria-label="Kép leválasztása"
            onClick={async () => {
              if (
                await ask(
                  "Leválasztod a képet?",
                  "A médiatárban megmarad.",
                  "Leválasztás",
                )
              )
                pick();
            }}
          >
            <Trash2 size={17} />
          </button>
        )}
      </div>
      {show && (
        <Dialog
          wide
          title="Képválasztás"
          close={() => {
            if (!uploading) set(false);
          }}
        >
          <MediaBrowser
            {...library}
            report={lock}
            selected={value}
            onPick={(m) => {
              pick(m);
              lock(false);
              set(false);
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
export function StatusFilter({
  value,
  set,
  images = false,
}: {
  value: string;
  set: (s: string) => void;
  images?: boolean;
}) {
  return (
    <select
      aria-label="Állapot szerinti szűrés"
      value={value}
      onChange={(e) => set(e.target.value)}
    >
      <option value="">Minden állapot</option>
      <option value="local">Helyi piszkozat</option>
      <option value="draft">Szerveroldali piszkozat</option>
      <option value="updated">Módosított</option>
      <option value="published">Publikált</option>
      {images && <option value="missing">Kép nélkül</option>}
    </select>
  );
}

import { useEffect, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import Bold from "@tiptap/extension-bold";
import Highlight from "@tiptap/extension-highlight";
import { BulletList, ListItem } from "@tiptap/extension-list";
import { UndoRedo } from "@tiptap/extensions";
import { labels, type Block } from "../content";
import type { Media } from "../shared";
import { uploadImage } from "./upload";
import { Input } from "./input";
import {
  Bold as BoldIcon,
  Highlighter,
  List,
  Undo2,
  Redo2,
  Pencil,
} from "lucide-react";

type Props = {
  images: Media[];
  onUpload: (image: Media) => void;
  onEdit: (editing: boolean) => void;
};
type Catalog = { rows: Block[]; draftMode: boolean };
const url = "/api/admin/content";
const order = Object.keys(labels);
const title = (row: Block) => labels[row.name] ?? row.name;
async function request(path: string, body?: Block) {
  const result = await fetch(
    url + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = (await result.json().catch(() => null)) as
    (Catalog & { message?: string }) | null;
  if (!result.ok || !data)
    throw Error(
      data?.message ??
        "A kérés sikertelen. Frissítés előtt másold ki a módosításaidat.",
    );
  return data;
}

export default function Content(props: Props) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [row, setRow] = useState<Block>();
  const [notice, setNotice] = useState("");
  const [query, search] = useState("");
  async function load() {
    try {
      setCatalog(await request(""));
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  function select(item?: Block) {
    props.onEdit(!!item);
    setRow(item);
    setNotice("");
    scrollTo(0, 0);
  }
  if (row && catalog)
    return (
      <Edit
        {...props}
        initial={row}
        mode={catalog.draftMode}
        close={(message) => {
          select();
          if (message) {
            setNotice(message);
            setCatalog(undefined);
            void load();
          }
        }}
      />
    );
  const visible = catalog?.rows
    .filter((i) =>
      [title(i), i.title, i.name]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  return (
    <>
      <h1>Weboldal tartalma</h1>
      {notice && (
        <p className="note" role="status">
          {notice}
        </p>
      )}
      {!visible ? (
        notice ? (
          <button onClick={load}>Újrapróbálás</button>
        ) : (
          <p>Betöltés…</p>
        )
      ) : (
        <>
          <div className="flex items-center justify-between gap-4 mb-5">
            <Input
              className="max-w-sm bg-white"
              aria-label="Blokk keresése"
              placeholder="Keresés a tartalmi blokkok között"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            <span className="whitespace-nowrap">{visible.length} blokk</span>
          </div>
          <div className="rounded-xl bg-white divide-y divide-stone-100">
            {visible.map((i) => (
              <button
                key={i.id}
                type="button"
                className="w-full border-0 justify-start text-left p-4 hover:bg-emerald-50 flex-wrap"
                onClick={() => select(i)}
              >
                <span className="min-w-36 flex-1">
                  {title(i)}
                  <small className="block text-stone-500 mt-1">{i.title}</small>
                </span>
                <span
                  className={
                    i.revision || i.status !== "published"
                      ? "text-amber-800"
                      : "text-emerald-800"
                  }
                >
                  {i.revision
                    ? "Helyi piszkozat"
                    : i.status === "published"
                      ? "Publikált"
                      : i.status === "updated"
                        ? "Módosított"
                        : "CMS-piszkozat"}
                </span>
                <Pencil size={16} />
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Edit({
  initial,
  mode,
  images,
  onUpload,
  close,
}: Props & {
  initial: Block;
  mode: boolean;
  close: (message?: string) => void;
}) {
  const [row, set] = useState(initial);
  const [preview, toggle] = useState(false);
  const [busy, wait] = useState(false);
  const [note, notify] = useState("");
  const [filter, search] = useState("");
  const editor = useEditor({
    injectCSS: false,
    extensions: [
      Document,
      Paragraph,
      Text,
      Bold,
      Highlight.configure({ multicolor: false }),
      BulletList,
      ListItem,
      UndoRedo,
    ],
    content: initial.content,
    editorProps: {
      attributes: { "aria-label": "Formázott szöveg", class: "block-text" },
    },
    shouldRerenderOnTransaction: true,
  });
  const image = images.find((i) => i.id === row.imageId);
  async function send(action: string, label: string) {
    if (!editor || busy) return;
    if (
      action !== "draft" &&
      !confirm(label + " a tesztprojektben?\n" + title(row))
    )
      return;
    wait(true);
    editor.setEditable(false);
    try {
      await request("/" + row.id + "/" + action, {
        ...row,
        content: editor.getJSON(),
      });
      close(
        (
          {
            draft: "Helyi piszkozat mentve.",
            save: "CMS-piszkozat mentve.",
            discard: "Helyi piszkozat elvetve.",
            publish: "Publikálva a tesztprojektben.",
            unpublish: "Publikálás visszavonva.",
          } as Record<string, string>
        )[action],
      );
    } catch (e) {
      notify((e as Error).message);
      scrollTo(0, 0);
      editor.setEditable(!preview);
    } finally {
      wait(false);
    }
  }
  async function upload(file: File) {
    wait(true);
    notify("Kép feltöltése…");
    try {
      const img = await uploadImage(file);
      onUpload(img);
      set({ ...row, imageId: img.id });
      notify("Kép feltöltve. A hozzárendeléshez mentsd a blokkot.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      wait(false);
      scrollTo(0, 0);
    }
  }
  if (!editor) return <p>Betöltés…</p>;
  const tools = [
    [
      "Félkövér",
      BoldIcon,
      () => editor.chain().focus().toggleBold().run(),
      "bold",
    ],
    [
      "Kiemelés",
      Highlighter,
      () => editor.chain().focus().toggleHighlight().run(),
      "highlight",
    ],
    [
      "Felsorolás",
      List,
      () => editor.chain().focus().toggleBulletList().run(),
      "bulletList",
    ],
    ["Visszavonás", Undo2, () => editor.chain().focus().undo().run(), ""],
    ["Újra", Redo2, () => editor.chain().focus().redo().run(), ""],
  ] as const;
  return (
    <fieldset disabled={busy} className="min-w-0">
      <h1>{title(row)}</h1>
      <p>
        {mode
          ? "A CMS-piszkozat külön publikálható."
          : "A helyi piszkozat csak itt látszik. A DatoCMS-be mentés azonnal publikál a tesztprojektben."}
      </p>
      {note && (
        <p role="status" className="note">
          {note}
        </p>
      )}
      <div className="my-4 flex flex-wrap gap-2">
        <button
          onClick={() => {
            if (
              (row === initial && !editor.can().undo()) ||
              confirm("Kilépsz a nem mentett változtatások elvetésével?")
            )
              close();
          }}
        >
          Vissza a listához
        </button>
        <button
          onClick={() => {
            editor.setEditable(preview);
            toggle(!preview);
          }}
        >
          {preview ? "Szerkesztés" : "Blokk előnézete"}
        </button>
      </div>
      <section className="rounded-xl bg-white p-5 space-y-4 mb-5">
        {preview ? (
          <>
            <h2 className="font-bold text-2xl">{row.title}</h2>
            <p>{row.subtitle}</p>
          </>
        ) : (
          (["title", "subtitle", "caption"] as const).map((field, index) => (
            <label className="block font-medium text-sm" key={field}>
              {["Cím", "Alcím", "Képaláírás"][index]}
              <Input
                className="mt-1"
                value={row[field]}
                onChange={(e) => set({ ...row, [field]: e.target.value })}
              />
            </label>
          ))
        )}
        {image && (
          <figure>
            <img
              className="rounded-lg max-h-60 object-contain"
              src={image.url}
              alt={row.caption}
            />
            {preview && <figcaption>{row.caption}</figcaption>}
          </figure>
        )}
        {!preview && (
          <>
            <details>
              <summary className="cursor-pointer">
                Kép kiválasztása vagy cseréje
              </summary>
              <Input
                className="my-2"
                placeholder="Kép keresése"
                aria-label="Kép keresése"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-h-64 overflow-auto p-1">
                {images
                  .filter((i) =>
                    i.name.toLowerCase().includes(filter.toLowerCase()),
                  )
                  .map((i) => (
                    <button
                      className="p-1 aria-pressed:ring-2 ring-emerald-700"
                      key={i.id}
                      aria-pressed={i.id === row.imageId}
                      onClick={() => set({ ...row, imageId: i.id })}
                    >
                      <img
                        className="w-full aspect-square object-cover"
                        loading="lazy"
                        src={i.url + "?w=200&h=200&fit=crop"}
                        alt={i.name}
                      />
                    </button>
                  ))}
              </div>
              <label className="block my-3">
                Feltöltés · JPG, PNG, WebP · 8 MB
                <input
                  className="block max-w-full"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = "";
                  }}
                />
              </label>
              {image && (
                <button onClick={() => set({ ...row, imageId: "" })}>
                  Kép leválasztása
                </button>
              )}
            </details>
            <div className="flex flex-wrap gap-1">
              {tools.map(([name, Icon, command, mark]) => (
                <button
                  key={name}
                  title={name}
                  aria-label={name}
                  className="p-2 aria-pressed:bg-emerald-100"
                  aria-pressed={!!mark && editor.isActive(mark)}
                  onClick={command}
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </>
        )}
        <EditorContent editor={editor} />
      </section>
      <div className="flex gap-2 flex-wrap">
        {!!row.revision && (
          <button onClick={() => send("discard", "Helyi piszkozat elvetése")}>
            Piszkozat elvetése
          </button>
        )}
        <button onClick={() => send("draft", "Mentés")}>
          Helyi piszkozat mentése
        </button>
        {mode && (
          <button onClick={() => send("save", "CMS-piszkozat mentése")}>
            Mentés a DatoCMS-be
          </button>
        )}
        {mode && !row.revision && row.status !== "draft" && (
          <button
            disabled={row !== initial || editor.can().undo()}
            onClick={() => send("unpublish", "Publikálás visszavonása")}
          >
            Publikálás visszavonása
          </button>
        )}
        <button
          className="primary"
          onClick={() => send("publish", "Mentés és publikálás")}
        >
          Mentés és publikálás
        </button>
      </div>
    </fieldset>
  );
}

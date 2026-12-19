import {adminImage} from "../catalog";
import { useState } from "react";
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
import { searchKey } from "../catalog";
import { Badge, StatusFilter, SearchBox, Picture } from "./common";
import { ask, discard, useDirty } from "./dialogs";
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
  target: string;
  catalog: Catalog;
  refresh: () => Promise<void>;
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
  const { catalog } = props;
  const [row, setRow] = useState<Block | undefined>(() =>
    catalog.rows.find((r) => r.id === props.target),
  );
  const [notice, setNotice] = useState("");
  const [status, filter] = useState("");
  const [query, search] = useState("");
  function select(item?: Block) {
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
            filter("");
            search("");
            void props.refresh();
          }
        }}
      />
    );
  const visible = catalog.rows
    .filter(
      (i) =>
        (!status || status === (i.revision ? "local" : i.status)) &&
        searchKey([title(i), i.title, i.name, i.subtitle].join(" ")).includes(
          searchKey(query),
        ),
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
      <div className="toolbar">
        <SearchBox
          placeholder="Keresés a tartalmi blokkok között"
          value={query}
          set={search}
        />
        <StatusFilter value={status} set={filter} />
        <span className="whitespace-nowrap">{visible.length} blokk</span>
      </div>
      <div className="rounded-xl bg-white divide-y divide-stone-100">
        {!visible.length && (
          <p className="p-6">Nincs találat. Próbálj másik szűrőt.</p>
        )}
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
            <Badge state={i.revision ? "local" : i.status} />
            <Pencil size={16} />
          </button>
        ))}
      </div>
    </>
  );
}
function Edit({
  onEdit,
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
      !(await ask(
        label + (action === "discard" ? "?" : " a tesztprojektben?"),
        title(row),
        label,
        action === "discard" || action === "unpublish",
      ))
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
            save: "Szerveroldali piszkozat mentve.",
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
  useDirty(busy || row !== initial || !!editor?.can().undo(), onEdit);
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
      <Badge state={row.revision ? "local" : row.status} />
      <p>
        {mode
          ? "A szerveroldali piszkozat külön publikálható."
          : "A helyi piszkozat csak itt látszik. A mentés azonnal publikál a tesztprojektben."}
      </p>
      {note && (
        <p role="status" className="note">
          {note}
        </p>
      )}
      <div className="my-4 flex flex-wrap gap-2">
        <button
          onClick={async () => {
            if ((row === initial && !editor.can().undo()) || (await discard()))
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
        {preview && image && (
          <figure>
            <img
              className="rounded-lg max-h-60 object-contain"
              src={adminImage(image.url)}
              alt={row.caption}
            />
            {preview && <figcaption>{row.caption}</figcaption>}
          </figure>
        )}
        {!preview && (
          <>
            <Picture
              library={{ images, onUpload }}
              value={image?.url ?? ""}
              pick={(m) => set({ ...row, imageId: m?.id ?? "" })}
            />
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
      <div className="actions">
        {!!row.revision && (
          <button onClick={() => send("discard", "Helyi piszkozat elvetése")}>
            Piszkozat elvetése
          </button>
        )}
        <button onClick={() => send("draft", "Mentés")}>
          Helyi piszkozat mentése
        </button>
        {mode && (
          <button onClick={() => send("save", "Szerveroldali piszkozat mentése")}>
            Mentés piszkozatként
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

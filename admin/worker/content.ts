import { connect, CmsError } from "./cms.ts";
import { fromDato, toDato, type Block } from "../content.ts";
import type { Env } from "./auth.ts";

const modelId = "Xa-PgSCKS4K4a_VtTkr4dA";
function stale(): never {
  throw new CmsError(
    409,
    "Más is módosította a blokkot. Frissítsd az oldalt, mielőtt újra mented.",
  );
}
function invalid(): never {
  throw new CmsError(400, "Érvénytelen tartalom vagy nem támogatott formázás.");
}
async function model(env: Env) {
  const client = await connect(env.DATO_WRITE_TOKEN);
  const type = await client.itemTypes.find("static_content");
  if (type.id !== modelId) stale();
  return { client, draftMode: type.draft_mode_active };
}
type Draft = { id: string; content: string; revision: number };
export async function blocks(env: Env) {
  const { client, draftMode } = await model(env);
  const read = await fetch("https://graphql.datocms.com/", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.DATO_READ_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: "{_allStaticContentsMeta{count}}" }),
  });
  // The delivery index can lag behind a successful management API write.
  const access = (
    (await read.json()) as {
      data?: { _allStaticContentsMeta: { count: number } };
    }
  ).data?._allStaticContentsMeta;
  if (!access)
    throw new CmsError(403, "A Static Content olvasása nem engedélyezett.");
  const local = (
    await env.DB.prepare(
      "SELECT id,content,revision FROM content_draft",
    ).all<Draft>()
  ).results;
  const rows: Block[] = [];
  for await (const item of client.items.listPagedIterator(
    { filter: { type: modelId }, version: "current" },
    { perPage: 100 },
  )) {
    const draft = local.find((d) => d.id === item.id);
    rows.push({
      title: item.title ?? "",
      subtitle: item.subtitle ?? "",
      caption: item.caption ?? "",
      imageId: (item.image as { upload_id: string } | null)?.upload_id ?? "",
      content: fromDato(item.content),
      version: item.meta.current_version,
      ...(draft ? JSON.parse(draft.content) : {}),
      id: item.id,
      name: item.name,
      status: item.meta.status,
      revision: draft?.revision ?? 0,
    });
  }
  return { rows, draftMode };
}
export async function modify(
  env: Env,
  id: string,
  action: string,
  b: Block,
  editor: string,
) {
  if (
    !b ||
    id !== b.id ||
    !/^[-\w]{1,80}$/.test(id) ||
    !Number.isSafeInteger(b.revision) ||
    b.revision < 0
  )
    invalid();
  const db = env.DB;
  const discard = async () =>
    (
      await db
        .prepare("DELETE FROM content_draft WHERE id=? AND revision=?")
        .bind(id, b.revision)
        .run()
    ).meta.changes === 1;
  if (action === "discard") {
    if (!(await discard())) stale();
    return { ok: true };
  }
  const { client, draftMode } = await model(env);
  const current = await client.items.find(id, { version: "current" });
  if (
    current.item_type.id !== modelId ||
    current.meta.current_version !== b.version ||
    current.meta.status !== b.status
  )
    stale();
  const local = await db
    .prepare("SELECT revision FROM content_draft WHERE id=?")
    .bind(id)
    .first<{ revision: number }>();
  if ((local?.revision ?? 0) !== b.revision) stale();
  if (action === "unpublish" && draftMode && !local) {
    await client.items.unpublish(id);
    return { ok: true };
  }
  if (!["draft", "save", "publish"].includes(action)) invalid();
  const { title, subtitle, caption, imageId, content, version } = b;
  if (
    ![title, subtitle, caption, imageId].every(
      (v) => typeof v === "string" && v.length <= 1000,
    )
  )
    invalid();
  let structured;
  try {
    structured = toDato(content);
  } catch {
    invalid();
  }
  if (action === "draft") {
    const json = JSON.stringify({
      title,
      subtitle,
      caption,
      imageId,
      content,
      version,
    });
    const query = local
      ? db
          .prepare(
            "UPDATE content_draft SET content=?,editor=?,revision=revision+1 WHERE id=? AND revision=?",
          )
          .bind(json, editor, id, b.revision)
      : db
          .prepare(
            "INSERT INTO content_draft VALUES(?,?,1,?) ON CONFLICT(id) DO NOTHING",
          )
          .bind(id, json, editor);
    if ((await query.run()).meta.changes !== 1) stale();
    return { ok: true };
  }
  if (action === "save" && !draftMode) stale();
  const old = current.image as { upload_id: string } | null;
  if (
    imageId &&
    imageId !== old?.upload_id &&
    (!/^[-\w]+$/.test(imageId) ||
      !(await client.uploads.find(imageId)).is_image)
  )
    invalid();
  const changed = await client.items.update(id, {
    title,
    subtitle,
    caption,
    content: structured,
    ...(imageId === (old?.upload_id ?? "")
      ? {}
      : {
          image: imageId
            ? {
                upload_id: imageId,
                alt: null,
                title: null,
                custom_data: {},
                focal_point: null,
              }
            : null,
        }),
    meta: { current_version: version },
  });
  if (local && !(await discard())) stale();
  if (
    action === "publish" &&
    draftMode &&
    changed.meta.status !== "published"
  ) {
    const saved = await client.items.find(id, { version: "current" });
    if (saved.meta.current_version !== changed.meta.current_version) stale();
    await client.items.publish(id);
  }
  const result = await client.items.find(id, { version: "current" });
  if (
    result.meta.current_version !== changed.meta.current_version ||
    (action === "publish" && result.meta.status !== "published")
  )
    stale();
  return { ok: true };
}

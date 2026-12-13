import type { Fields, Row } from "../shared.ts";

// Old D1 drafts predate the switch to the cloned CMS. Only reconcile a
// matching source asset, never replace an arbitrary image by filename.
export function overlay(
  id: string,
  revision: number,
  draft: Fields & Partial<Row>,
  current?: Row,
): Row {
  const row: Row = {
    ...draft,
    id,
    revision,
    published: current?.published ?? false,
    cmsStatus: current?.cmsStatus,
  };
  if (current?.version && !draft.version) {
    row.version = current.version;
    if (draft.brand === current.brand) row.brandId = current.brandId;
    if (
      draft.image.replace(
        "https://www.datocms-assets.com/146857/",
        "https://www.datocms-assets.com/240505/",
      ) === current.image
    )
      row.image = current.image;
    row.legacyChanges = (
      ["title", "name", "date", "brand", "fenceType", "image"] as const
    )
      .filter((key) => row[key] !== current[key])
      .map((key) => (current[key] || "–") + " → " + (row[key] || "–"));
  }
  return row;
}

export interface PublishedSource {
  list(): Promise<Row[]>;
}

export function drafts(db: D1Database) {
  return {
    async list(source: PublishedSource) {
      const rows = new Map((await source.list()).map((row) => [row.id, row]));
      const { results } = await db
        .prepare("SELECT id, content, revision FROM reference_draft")
        .all<{ id: string; content: string; revision: number }>();
      for (const draft of results)
        rows.set(
          draft.id,
          overlay(
            draft.id,
            draft.revision,
            JSON.parse(draft.content),
            rows.get(draft.id),
          ),
        );
      return [...rows.values()];
    },
    async save(
      id: string,
      fields: Fields & Pick<Row, "brandId" | "version">,
      revision: number,
      editor: string,
    ) {
      const content = JSON.stringify(fields);
      const query =
        revision === 0
          ? db
              .prepare(
                "INSERT INTO reference_draft(id,content,editor) VALUES(?,?,?) ON CONFLICT(id) DO NOTHING",
              )
              .bind(id, content, editor)
          : db
              .prepare(
                "UPDATE reference_draft SET content=?, editor=?, revision=revision+1, updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?",
              )
              .bind(content, editor, id, revision);
      return (await query.run()).meta.changes === 1;
    },
    async discard(id: string, revision: number) {
      return (
        (
          await db
            .prepare("DELETE FROM reference_draft WHERE id=? AND revision=?")
            .bind(id, revision)
            .run()
        ).meta.changes === 1
      );
    },
  };
}

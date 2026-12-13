import type { Fields, Row } from "../shared.ts";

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
        rows.set(draft.id, {
          ...JSON.parse(draft.content),
          id: draft.id,
          revision: draft.revision,
          published: rows.get(draft.id)?.published ?? false,
          cmsStatus: rows.get(draft.id)?.cmsStatus,
        });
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

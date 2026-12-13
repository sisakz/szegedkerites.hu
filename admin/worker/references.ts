import type { Fields, Row } from "../shared.ts";

export interface PublishedSource {
  list(): Promise<Row[]>;
}

type RecordData = Omit<Fields, "brand" | "image"> & {
  id: string;
  brand: { name: string } | null;
  image: { url: string } | null;
};

export function datoSource(token: string): PublishedSource {
  return {
    async list() {
      if (!token) throw new Error("Missing read token");
      const rows: Row[] = [];
      for (;;) {
        const response = await fetch("https://graphql.datocms.com/", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query: `{ allReferences(first: 100, skip: ${rows.length}, orderBy: _createdAt_ASC) {
          id title name date fenceType brand { name } image { url }
        }}`,
          }),
        });
        if (!response.ok) throw new Error("CMS unavailable");
        const result = (await response.json()) as {
          data?: { allReferences: RecordData[] };
          errors?: unknown;
        };
        const items = result.data?.allReferences;
        if (result.errors || !Array.isArray(items))
          throw new Error("Invalid CMS response");
        for (const item of items)
          rows.push({
            id: item.id,
            title: item.title ?? "",
            name: item.name ?? "",
            date: item.date ?? "",
            fenceType: item.fenceType ?? "",
            brand: item.brand?.name ?? "",
            image: item.image?.url ?? "",
            revision: 0,
            published: true,
          });
        if (items.length < 100) return rows;
      }
    },
  };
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
          published: rows.has(draft.id),
        });
      return [...rows.values()];
    },
    async save(id: string, fields: Fields, revision: number, editor: string) {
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

export type Fields = {
  title: string;
  name: string;
  fenceType: string;
  date: string;
  brand: string;
  image: string;
};
export type Row = Fields & {
  id: string;
  revision: number;
  published: boolean;
  brandId?: string;
  version?: string;
  cmsStatus?: string;
  draftMode?: boolean;
  legacyChanges?: string[];
};
export type Media = { id: string; url: string; name: string };
export const empty: Fields = {
  title: "",
  name: "",
  date: "",
  fenceType: "",
  brand: "",
  image: "",
};

export function parseFields(input: unknown): Fields | null {
  if (!input || typeof input !== "object") return null;
  const fields = { ...empty };
  for (const key of Object.keys(empty) as (keyof Fields)[]) {
    const value = (input as Record<string, unknown>)[key];
    if (
      typeof value !== "string" ||
      value.length > (key === "image" ? 2048 : 200)
    )
      return null;
    fields[key] = value.trim();
  }
  if (
    !fields.title ||
    (fields.image &&
      !/^\/api\/catalog\/images\/[a-f0-9]{64}$/.test(fields.image))
  )
    return null;
  if (
    fields.date &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) ||
      !Number.isFinite(Date.parse(fields.date)) ||
      new Date(fields.date).toISOString().slice(0, 10) !== fields.date)
  )
    return null;
  return fields;
}

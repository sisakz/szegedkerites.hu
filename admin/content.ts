import type { JSONContent } from "@tiptap/core";

export type Block = {
  id: string;
  name: string;
  title: string;
  subtitle: string;
  caption: string;
  imageId: string;
  content: JSONContent;
  version: string;
  revision: number;
  status: string;
};
export const labels: Record<string, string> = {
  newAddress: "Fejléc – címváltozás",
  "benefits-section": "Előnyök – bevezető",
  "benefit-card-garantiee": "Előnyök – garancia",
  "benefit-card-experience": "Előnyök – tapasztalat",
  "benefit-card-service": "Előnyök – szolgáltatás",
  "products-section": "Termékek – bevezető",
  "product-card-2d-kerites": "Termékek – 2D kerítések",
  "product-card-3d-kerites": "Termékek – 3D kerítések",
  "experiences-section": "Tapasztalat és szakértelem",
  "references-section": "Referenciák – bevezető",
  "services-section": "Szolgáltatások – bevezető",
  "service-card-advice": "Szolgáltatások – tanácsadás",
  "service-card-implementation": "Szolgáltatások – telepítés",
  "landscape-gardering-section": "Kertépítés",
  footer: "Lábléc – elérhetőségek",
};
type Node = {
  type: string;
  value?: string;
  marks?: string[];
  style?: string;
  children?: Node[];
};
const types: Record<string, string> = {
  root: "doc",
  paragraph: "paragraph",
  list: "bulletList",
  listItem: "listItem",
  span: "text",
};
const allowed: Record<string, string[]> = {
  doc: ["paragraph", "bulletList"],
  paragraph: ["text"],
  bulletList: ["listItem"],
  listItem: ["paragraph", "bulletList"],
};
function invalid(): never {
  throw Error("Unsupported structured text");
}
export function fromDato(input: unknown): JSONContent {
  const doc = input as { schema: string; document: Node };
  if (!doc) return { type: "doc", content: [{ type: "paragraph" }] };
  if (doc.schema !== "dast" || doc.document.type !== "root") invalid();
  function read(n: Node): JSONContent {
    if (
      !Object.hasOwn(types, n.type) ||
      (n.type === "list" && n.style !== "bulleted")
    )
      invalid();
    if (n.type === "span") {
      const marks = (n.marks ?? []).map((m) => ({
        type: m === "strong" ? "bold" : m === "highlight" ? m : invalid(),
      }));
      return {
        type: "text",
        text: n.value,
        ...(marks.length ? { marks } : {}),
      };
    }
    return {
      type: types[n.type],
      content: n
        .children!.map(read)
        .filter((child) => child.type !== "text" || child.text !== ""),
    };
  }
  const value = read(doc.document);
  toDato(value);
  return value;
}
export function toDato(input: JSONContent) {
  function write(n: JSONContent, depth: number): Node {
    if (!n?.type || depth > 12) invalid();
    if (n.type === "text") {
      if (typeof n.text !== "string") invalid();
      const marks = (n.marks ?? []).map((m) =>
        m.type === "bold"
          ? "strong"
          : m.type === "highlight"
            ? m.type
            : invalid(),
      );
      return {
        type: "span",
        value: n.text,
        ...(marks.length ? { marks } : {}),
      };
    }
    if (!Object.hasOwn(allowed, n.type)) invalid();
    const children = (n.content ?? []).map((child) => {
      if (!allowed[n.type!].includes(child.type ?? "")) invalid();
      return write(child, depth + 1);
    });
    if (!children.length) {
      if (n.type !== "paragraph") invalid();
      children.push({ type: "span", value: "" });
    }
    if (n.type === "bulletList")
      return { type: "list", style: "bulleted", children };
    return { type: n.type === "doc" ? "root" : n.type, children };
  }
  if (input?.type !== "doc") invalid();
  return { schema: "dast" as const, document: write(input, 0) };
}

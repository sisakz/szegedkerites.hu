export const icons = [
  "fence",
  "tree",
  "grid",
  "mesh",
  "layers",
  "slats",
  "house",
  "box",
  "gate",
  "tools",
] as const;
export type IconKey = (typeof icons)[number];
export type Category = {
  id: string;
  parent: string | null;
  name: string;
  icon: IconKey;
  image: string;
  position: number;
  revision: number;
};
export type Variant = {
  sku: string;
  size: string;
  color: string;
  detail: string;
  price: number | null;
};
export type DocumentLink = { name: string; url: string };
export const states = {
  draft: "Piszkozat",
  ready: "Kész",
  archived: "Archivált",
};
export type Product = {
  id: string;
  category: string;
  name: string;
  description: string;
  image: string;
  unit: string;
  variants: Variant[];
  documents: DocumentLink[];
  state: keyof typeof states;
  revision: number;
  updated?: string;
};
export type Catalog = { categories: Category[]; products: Product[] };
export type Snapshot = {
  revision: number;
  updated: string;
  editor: string;
  snapshot: Product;
};
export const units = [
  "db",
  "m",
  "m²",
  "m³",
  "tekercs",
  "csomag",
  "készlet",
  "kg",
  "pár",
  "szett",
];
export function blankVariant(): Variant {
  return { sku: "", size: "", color: "", detail: "", price: null };
}
export function blankProduct(category: string): Product {
  return {
    id: crypto.randomUUID(),
    category,
    name: "",
    description: "",
    image: "",
    unit: "db",
    variants: [blankVariant()],
    documents: [],
    state: "draft",
    revision: 0,
  };
}
export const normalized = (s: string) =>
  s.normalize("NFC").trim().toLocaleLowerCase("hu");
export const searchKey = (s: string) =>
  normalized(s).normalize("NFD").replace(/\p{M}/gu, "").replace(/[×]/g, "x");
export const categoryName = (categories: Category[], id: string) => {
  const c = categories.find((x) => x.id === id);
  return [categories.find((x) => x.id === c?.parent)?.name, c?.name]
    .filter(Boolean)
    .join(" / ");
};
export const money = (price: number | null) =>
  price === null
    ? "Nincs ár"
    : new Intl.NumberFormat("hu-HU").format(price) + " Ft";

export class Invalid extends Error {}
function check(value: unknown, msg: string): asserts value {
  if (!value) throw new Invalid(msg);
}
function str(v: unknown, max: number, field: string, required = false) {
  check(
    typeof v === "string" &&
      v.trim().length <= max &&
      (!required || v.trim()) &&
      !v.includes("\0"),
    field +
      " – " +
      (required ? "kötelező, " : "") +
      "legfeljebb " +
      max +
      " karakter.",
  );
  return v.trim().normalize("NFC");
}
function identity(id: string, revision: number) {
  check(
    typeof id === "string" &&
      /^[a-zA-Z0-9_-]{1,64}$/.test(id) &&
      Number.isSafeInteger(revision) &&
      revision >= 0,
    "Hibás azonosító vagy verzió.",
  );
  return { id, revision };
}
export const mediaPath = "/api/catalog/images/";
export const mediaId = (url: string) =>
  url.match(/^\/api\/catalog\/images\/([a-f0-9]{64})$/)?.[1];
export function adminImage(url: string) {
  const id = mediaId(url);
  return id ? "/api/admin/media/" + id : url;
}
function picture(value: string) {
  const url = str(value, 2048, "Kép");
  check(
    !url || !!mediaId(url),
    "A katalógus médiatárából válassz képet.",
  );
  return url;
}
export function categoryInput(c: Category): Category {
  check(
    c &&
      icons.includes(c.icon) &&
      Number.isInteger(c.position) &&
      c.position >= 0 &&
      c.position <= 9999,
    "Ellenőrizd az ikont és a sorrendet (0–9999).",
  );
  const parent =
    c.parent === null ? null : str(c.parent, 64, "Főkategória", true);
  check(
    parent !== c.id,
    "Egy kategória nem lehet saját magának az alkategóriája.",
  );
  return {
    ...identity(c.id, c.revision),
    parent,
    name: str(c.name, 100, "Kategórianév", true),
    image: picture(c.image),
    icon: c.icon,
    position: c.position,
  };
}
export function productInput(p: Product): Product {
  check(
    p && Object.hasOwn(states, p.state) && units.includes(p.unit),
    "Ellenőrizd az állapotot és a mértékegységet.",
  );
  const category = str(p.category, 64, "Kategória", true),
    name = str(p.name, 160, "Terméknév", true),
    description = str(p.description, 12000, "Leírás");
  const image = picture(p.image);
  check(
    Array.isArray(p.variants) &&
      p.variants.length > 0 &&
      p.variants.length <= 100,
    "1–100 változat adható meg.",
  );
  check(
    Array.isArray(p.documents) && p.documents.length <= 12,
    "Legfeljebb 12 dokumentum csatolható.",
  );
  const used = new Set<string>();
  const variants = p.variants.map((v, i) => {
    const label = i + 1 + ". változat";
    check(v && typeof v === "object", "Hibás változat.");
    const sku = str(v.sku, 64, label + " cikkszáma", true);
    check(!used.has(normalized(sku)), "Ismétlődő cikkszám: " + sku);
    used.add(normalized(sku));
    check(
      v.price === null ||
        (Number.isSafeInteger(v.price) && v.price >= 0 && v.price <= 999999999),
      label + " – az ár egész forint legyen 0 és 999 999 999 között.",
    );
    return {
      sku,
      size: str(v.size, 120, label + " mérete"),
      color: str(v.color, 100, label + " színe"),
      detail: str(v.detail, 240, label + " jellemzője"),
      price: v.price,
    };
  });
  const documents = p.documents.map((d, i) => {
    check(d && typeof d === "object", "Hibás dokumentum.");
    const name = str(d.name, 100, "Dokumentumnév", true),
      url = str(d.url, 2048, "Hivatkozás", true);
    check(
      URL.canParse(url) &&
        new URL(url).protocol === "https:" &&
        !new URL(url).username &&
        !new URL(url).password,
      i + 1 + ". dokumentum – adj meg érvényes HTTPS-hivatkozást.",
    );
    return { name, url };
  });
  if (p.state === "ready")
    check(
      description && image,
      "A Kész állapothoz kép és leírás is szükséges.",
    );
  return {
    ...identity(p.id, p.revision),
    name,
    category,
    image,
    description,
    unit: p.unit,
    variants,
    documents,
    state: p.state,
  };
}

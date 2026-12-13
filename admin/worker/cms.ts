import { buildClient, type ApiTypes } from "@datocms/cma-client";
import { parseFields, type Row } from "../shared.ts";

const PROJECT = "240505";
const MODEL = "bGKP29G_SHSwol_otkb4mQ";
export class CmsError extends Error {
  status: 400 | 403 | 409;
  constructor(status: 400 | 403 | 409, message: string) {
    super(message);
    this.status = status;
  }
}
function conflict(): never {
  throw new CmsError(409, "A rekord megváltozott. Frissítsd a listát.");
}
function invalid(): never {
  throw new CmsError(
    400,
    "Ellenőrizd a referencia adatait és a kiválasztott képet.",
  );
}
export function guardProject(id: string) {
  if (id !== PROJECT)
    throw new CmsError(403, "Csak a 240505 tesztprojekt használható.");
}

export async function connect(token: string) {
  if (!token) throw new CmsError(403, "Hiányzik a tesztprojekt írási kulcsa.");
  const client = buildClient({ apiToken: token, environment: "main" });
  guardProject((await client.site.find()).id);
  return client;
}
function media(asset: ApiTypes.Upload) {
  return { id: asset.id, url: asset.url, name: asset.filename };
}
function picture(url: string) {
  return url.startsWith("https://www.datocms-assets.com/" + PROJECT + "/");
}
function modelCheck(item: ApiTypes.Item, version: string) {
  if (
    item.item_type.id !== MODEL ||
    !version ||
    item.meta.current_version !== version
  )
    conflict();
}

async function choices(
  client: Awaited<ReturnType<typeof connect>>,
  read: string,
) {
  const [model, fields, response] = await Promise.all([
    client.itemTypes.find("reference"),
    client.fields.list("reference"),
    fetch("https://graphql.datocms.com/", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + read,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query:
          "{allBrands(first:100){id name} allReferences(first:100){ image {url} }}",
      }),
    }),
  ]);
  if (model.id !== MODEL) conflict();
  const data = (
    (await response.json()) as {
      data?: {
        allBrands: { id: string; name: string }[];
        allReferences: { image: { url: string } | null }[];
      };
    }
  ).data;
  if (!data?.allBrands || !data.allReferences)
    throw new Error("Brands unavailable");
  if (data.allReferences.some((i) => i.image && !picture(i.image.url)))
    throw new CmsError(403, "Eltérő olvasási projekt.");
  const brands = data.allBrands;
  const types = (
    fields.find((f) => f.api_key === "fence_type")?.validators as {
      enum: { values: string[] };
    }
  ).enum.values;
  const images = [];
  for await (const asset of client.uploads.listPagedIterator(
    {},
    { perPage: 100 },
  )) {
    if (asset.is_image && picture(asset.url)) images.push(media(asset));
  }
  return { brands, images, types, draftMode: model.draft_mode_active };
}

export async function catalog(token: string, read: string) {
  const client = await connect(token);
  const options = await choices(client, read);
  const { brands, images } = options;
  const rows: Row[] = [];
  for await (const item of client.items.listPagedIterator(
    { filter: { type: MODEL }, version: "current" },
    { perPage: 100 },
  )) {
    const file = item.image as { upload_id: string } | null;
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    rows.push({
      id: item.id,
      title: text(item.title),
      name: text(item.name),
      date: text(item.date),
      fenceType: text(item.fence_type),
      brand: brands.find((b) => b.id === item.brand)?.name ?? "",
      brandId: text(item.brand),
      image: images.find((i) => i.id === file?.upload_id)?.url ?? "",
      revision: 0,
      version: item.meta.current_version,
      published: item.meta.status !== "draft",
      cmsStatus: item.meta.status ?? undefined,
    });
  }
  return { rows, ...options };
}

export async function change(
  token: string,
  read: string,
  action: string,
  row: Row,
) {
  if (!row || typeof row.id !== "string" || !/^[\w-]{1,80}$/.test(row.id))
    invalid();
  const client = await connect(token);
  const model = await client.itemTypes.find("reference");
  if (model.id !== MODEL) conflict();
  const fresh = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.id);
  if (fresh && (action !== "save" || row.version)) invalid();
  const current = fresh
    ? null
    : await client.items.find(row.id, { version: "current" });
  if (current) {
    modelCheck(current, row.version ?? "");
    if (row.cmsStatus && current.meta.status !== row.cmsStatus) conflict();
  }
  if (action === "delete" && current) return client.items.destroy(current.id);
  if (action === "unpublish" && current && model.draft_mode_active)
    return client.items.unpublish(current.id);
  if (action === "publish" && current && model.draft_mode_active)
    return client.items.publish(current.id);
  if (action !== "save") invalid();
  const data = parseFields(row);
  if (!data) invalid();
  const info = await choices(client, read);
  if (info.draftMode !== row.draftMode) conflict();
  const brand = info.brands.find(
    (b) => b.id === row.brandId && b.name === data.brand,
  );
  const image = info.images.find((i) => i.url === data.image);
  if (
    ((data.brand || row.brandId) && !brand) ||
    (data.image && !image) ||
    (data.fenceType && !info.types.includes(data.fenceType))
  )
    invalid();
  const original = current?.image as { upload_id: string } | null;
  const values = {
    name: data.name || null,
    title: data.title,
    date: data.date || null,
    brand: brand?.id ?? null,
    fence_type: data.fenceType || null,
    image: image
      ? original?.upload_id === image.id
        ? original
        : {
            upload_id: image.id,
            alt: null,
            title: null,
            custom_data: {},
            focal_point: null,
          }
      : null,
  };
  if (current)
    return client.items.update(current.id, {
      ...values,
      meta: { current_version: current.meta.current_version },
    });
  // Repeated creation requests for the same local UUID cannot duplicate a record.
  const id = btoa(
    String.fromCharCode(
      ...row.id
        .replaceAll("-", "")
        .match(/../g)!
        .map((x) => parseInt(x, 16)),
    ),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return client.items.create({
    ...values,
    id,
    item_type: { type: "item_type", id: MODEL },
  });
}

export async function upload(token: string, file: File) {
  if (!file || !file.size || file.size > 8 * 1024 * 1024) invalid();
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const starts = (...signature: number[]) =>
    signature.every((v, i) => bytes[i] === v);
  const ext = starts(255, 216, 255)
    ? "jpg"
    : starts(137, 80, 78, 71, 13, 10, 26, 10)
      ? "png"
      : starts(82, 73, 70, 70) &&
          String.fromCharCode(...bytes.slice(8)) === "WEBP"
        ? "webp"
        : null;
  if (!ext)
    throw new CmsError(400, "Csak JPEG, PNG vagy WebP kép tölthető fel.");
  const client = await connect(token);
  const filename =
    (file.name
      .replace(/\.[^.]*$/, "")
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 90) || "kep") +
    "." +
    ext;
  const target = await client.uploadRequest.create({ filename });
  if (new URL(target.url).protocol !== "https:") invalid();
  const result = await fetch(target.url, {
    method: "PUT",
    body: await file.arrayBuffer(),
    headers: target.request_headers as Record<string, string>,
    // Workerd rejects redirect:"error" on this compatibility date.
    // Manual mode leaves redirects unfollowed and !ok rejects them.
    redirect: "manual",
  });
  if (!result.ok) throw new CmsError(400,"A képtároló elutasította a feltöltést. Próbáld újra.");
  const asset = await client.uploads.create({ path: target.id });
  return media(asset);
}

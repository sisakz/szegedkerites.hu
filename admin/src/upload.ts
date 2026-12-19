import type { Media } from "../shared";

async function optimize(file: File) {
  const image = await createImageBitmap(file).catch(() => null);
  if (!image) throw Error("A képet nem sikerült megnyitni.");
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1,1600 / Math.max(image.width,image.height));
    canvas.width = Math.max(1,Math.round(image.width*scale));
    canvas.height = Math.max(1,Math.round(image.height*scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("A kép átméretezése sikertelen.");
    context.drawImage(image,0,0,canvas.width,canvas.height);
    for (const quality of [0.86,0.7,0.52]) {
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve,"image/webp",quality));
      if (blob && blob.size <= 1_500_000) return new File([blob],file.name,{type:blob.type});
    }
    throw Error("Tömörítés után is túl nagy a kép. Válassz kisebb felbontást.");
  } finally { image.close(); }
}

export async function uploadImage(file: File, catalog = false): Promise<Media> {
  if (!file.size || file.size > 8 * 1024 * 1024)
    throw Error("Válassz legfeljebb 8 MB-os, nem üres képet.");
  const form = new FormData();
  form.append("file", await optimize(file));
  const response = await fetch(catalog ? "/api/admin/media" : "/api/admin/images", {
    method: "POST",
    body: form,
  });
  if (response.status === 401)
    throw Error("Lejárt a munkamenet. Jelentkezz be újra.");
  if (!response.ok) {
    const details = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw Error(
      details?.message ??
        "A feltöltés sikertelen. Ellenőrizd a médiatárat az újrapróbálás előtt.",
    );
  }
  return (await response.json()) as Media;
}

import type { Media } from "../shared";

export async function uploadImage(file: File): Promise<Media> {
  if (!file.size || file.size > 8 * 1024 * 1024)
    throw Error("Válassz legfeljebb 8 MB-os, nem üres képet.");
  const form = new FormData();
  form.append("file", file);
  const response = await fetch("/api/admin/images", {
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

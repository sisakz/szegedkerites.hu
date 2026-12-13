import { useEffect } from "react";
export function ask(
  title: string,
  message: string,
  label = "Folytatás",
  danger = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    const el = document.createElement("dialog");
    el.className = "prompt";
    el.setAttribute("aria-label", title);
    const heading = document.createElement("h2");
    heading.textContent = title;
    const body = document.createElement("p");
    body.textContent = message;
    const actions = document.createElement("div");
    actions.className = "flex justify-end gap-2 flex-wrap";
    const cancel = document.createElement("button");
    cancel.textContent = "Mégse";
    cancel.onclick = () => el.close("cancel");
    const accept = document.createElement("button");
    accept.textContent = label;
    accept.className = danger ? "destructive" : "primary";
    accept.onclick = () => el.close("ok");
    actions.appendChild(cancel);
    actions.appendChild(accept);
    el.appendChild(heading);
    el.appendChild(body);
    el.appendChild(actions);
    el.onclose = () => {
      el.remove();
      resolve(el.returnValue === "ok");
    };
    document.body.appendChild(el);
    el.showModal();
    cancel.focus();
  });
}
export const discard = () =>
  ask(
    "Kilépsz mentés nélkül?",
    "A még nem mentett módosítások elvesznek.",
    "Kilépés mentés nélkül",
    true,
  );
export function useDirty(changed: boolean, report: (b: boolean) => void) {
  useEffect(() => {
    report(changed);
    return () => report(false);
  }, [changed, report]);
}
export async function api<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const result = await response.json().catch(() => null);
  if (response.status === 401)
    throw Error("Lejárt a munkamenet. Jelentkezz be újra.");
  if (!result || !response.ok)
    throw Error(
      (result as { message?: string })?.message ??
        "A kérés sikertelen. Ellenőrizd a kapcsolatot és próbáld újra.",
    );
  return result as T;
}

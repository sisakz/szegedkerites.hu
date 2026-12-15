import { useEffect, useRef, useState, type PointerEvent } from "react";
import { GripVertical } from "lucide-react";
import { categoryName, type Product, type Category } from "../catalog";
import { Dialog } from "./common";

type Target = { category: string; before: string | null };
type Props = {
  item: Product | Category;
  categories: Category[];
  products: Product[];
  disabled: boolean;
  move: (target: Target) => void;
};
export default function MoveHandle({
  item,
  categories,
  products,
  disabled,
  move,
}: Props) {
  const sorting = "parent" in item;
  const siblings = sorting
    ? categories.filter((c) => c.parent === item.parent)
    : [];
  const [menu, show] = useState(false),
    [category, choose] = useState(sorting ? "" : item.category),
    [before, place] = useState("");
  const cleanup = useRef<(() => void) | null>(null),
    dragged = useRef(false);
  useEffect(() => () => cleanup.current?.(), []);
  function start(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || disabled) return;
    const handle = e.currentTarget,
      id = e.pointerId,
      startX = e.clientX,
      startY = e.clientY;
    dragged.current = false;
    handle.setPointerCapture(id);
    let ghost: HTMLDivElement | undefined,
      marker: HTMLElement | null = null,
      frame = 0,
      x = startX,
      y = startY;
    function clear() {
      marker?.classList.remove("drop-before", "drop-after", "drop-end");
      marker = null;
    }
    function locate(): Target | undefined {
      clear();
      const el = document.elementFromPoint(x, y);
      const group = el?.closest<HTMLElement>("[data-group]");
      if (!group) return;
      const category = group.dataset.group!;
      if (sorting) {
        const hit = categories.find((c) => c.id === category);
        if (!hit) return;
        // A root category and all of its children form one drop target.
        const targetId = item.parent === null ? (hit.parent ?? hit.id) : hit.id;
        const index = siblings.findIndex((c) => c.id === targetId);
        if (index < 0 || targetId === item.id) return;
        const section = group.parentElement!;
        const rows = Array.from(
          section.querySelectorAll<HTMLElement>(":scope > [data-group]"),
        );
        const first = rows.find((r) => r.dataset.group === targetId);
        if (!first) return;
        const last =
          item.parent === null
            ? (rows.filter((r) => r.dataset.parent === targetId).at(-1) ??
              first)
            : first;
        const header = first
          .querySelector(".category-row")!
          .getBoundingClientRect();
        const above = y < header.top + header.height / 2;
        marker = above ? first : last;
        marker.classList.add(above ? "drop-before" : "drop-after");
        return {
          category: targetId,
          before: above ? targetId : (siblings[index + 1]?.id ?? null),
        };
      }
      const row = el?.closest<HTMLElement>("[data-product]");
      if (!row) {
        marker = group.querySelector(".category-row");
        marker?.classList.add("drop-end");
        return { category, before: null };
      }
      if (row.dataset.product === item.id) return;
      const rect = row.getBoundingClientRect(),
        above = y < rect.top + rect.height / 2;
      marker = row;
      row.classList.add(above ? "drop-before" : "drop-after");
      const next = above ? row : (row.nextElementSibling as HTMLElement | null);
      return { category, before: next?.dataset.product ?? null };
    }
    function scroll() {
      const dy = y < 60 ? -12 : y > innerHeight - 60 ? 12 : 0;
      if (dy) {
        window.scrollBy(0, dy);
        locate();
      }
      frame = requestAnimationFrame(scroll);
    }
    function track(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== id) return;
      x = ev.clientX;
      y = ev.clientY;
      if (!ghost) {
        if (Math.hypot(x - startX, y - startY) < 5) return;
        dragged.current = true;
        ghost = document.createElement("div");
        ghost.className = "drag-label";
        ghost.textContent = item.name;
        document.body.appendChild(ghost);
        scroll();
      }
      ghost.style.left = Math.max(4, Math.min(innerWidth - 210, x + 14)) + "px";
      ghost.style.top = Math.max(4, y - 46) + "px";
      locate();
    }
    function cancel() {
      clear();
      ghost?.remove();
      cancelAnimationFrame(frame);
      handle.removeEventListener("pointermove", track);
      handle.removeEventListener("pointerup", finish);
      handle.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("keydown", key);
      window.removeEventListener("blur", cancel);
      cleanup.current = null;
    }
    function finish(ev: globalThis.PointerEvent) {
      if (ev.pointerId !== id) return;
      x = ev.clientX;
      y = ev.clientY;
      const target = ghost && locate();
      cancel();
      if (target) move(target);
    }
    function key(ev: KeyboardEvent) {
      if (ev.key === "Escape") {
        dragged.current = true;
        cancel();
      }
    }
    cleanup.current = cancel;
    handle.addEventListener("pointermove", track);
    handle.addEventListener("pointerup", finish);
    handle.addEventListener("lostpointercapture", cancel);
    window.addEventListener("keydown", key);
    window.addEventListener("blur", cancel);
  }
  const choices = sorting
    ? siblings.filter((c) => c.id !== item.id)
    : products.filter((p) => p.category === category && p.id !== item.id);
  return (
    <>
      <button
        className="grip icon-btn"
        disabled={disabled}
        title="Húzd a helyére vagy kattints az áthelyezéshez"
        aria-label={"Áthelyezés – " + item.name}
        onPointerDown={start}
        onClick={(e) => {
          if (e.detail && dragged.current) return;
          if (sorting)
            place(
              siblings[siblings.findIndex((c) => c.id === item.id) + 1]?.id ??
                "",
            );
          else {
            choose(item.category);
            place("");
          }
          show(true);
        }}
      >
        <GripVertical size={20} />
      </button>
      {menu && (
        <Dialog title={"Áthelyezés – " + item.name} close={() => show(false)}>
          <div className="fields">
            {!sorting && (
              <label>
                Célkategória
                <select
                  value={category}
                  onChange={(e) => {
                    choose(e.target.value);
                    place("");
                  }}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {categoryName(categories, c.id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Hely a listában
              <select value={before} onChange={(e) => place(e.target.value)}>
                <option value="">A lista végére</option>
                {choices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}{" "}
                    {"variants" in p ? "(" + p.variants[0].sku + ") " : ""}elé
                  </option>
                ))}
              </select>
            </label>
            <div className="actions">
              <button onClick={() => show(false)}>Mégse</button>
              <button
                className="primary"
                onClick={() => {
                  show(false);
                  move({ category, before: before || null });
                }}
              >
                Áthelyezés
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}

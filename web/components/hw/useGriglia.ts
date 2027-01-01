"use client";
// Una griglia di caselle (Beat, Roll, Song, Auto) come una sola fermata del Tab: dentro ci si muove con le frecce (Maiusc =
// 4 caselle, un battito o 4 battute), Home e Fine vanno a inizio e fine riga, Invio fa il clic. Si torna sull'ultima casella
// dove eri ("roving tabindex"); la prima volta sulla prima premuta (aria-pressed), se no sulla prima.
// Le caselle sono quelle che rispondono a `cella` (di base [data-cella]); le righe sono i loro data-fila o, se mancano,
// l'elemento data-riga che le contiene (nessuno dei due: una riga sola). ↑ ↓ vanno alla casella più vicina in orizzontale
// nella riga sopra o sotto. Le caselle disabilitate (un battito con già 3 accordi) si saltano. `nativi` = tasti lasciati al
// controllo (sui cursori di Auto ↑ ↓ cambiano il valore).
import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from "react";

type Opzioni = {
  attiva?: () => boolean;
  onMossa?: (cella: HTMLElement, verticale: boolean) => void;
  cella?: string;
  nativi?: string[];
};

export function useGriglia<T extends HTMLElement = HTMLDivElement>({ attiva, onMossa, cella = "[data-cella]", nativi = [] }: Opzioni = {}) {
  const ref = useRef<T | null>(null);
  const ultima = useRef<string | null>(null);
  const scelta = `${cella}:not(:disabled)`;
  const chiave = (c: HTMLElement) => c.dataset.cella ?? c.dataset.k ?? null;

  // dopo ogni render: una sola casella con tabIndex 0
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const celle = [...box.querySelectorAll<HTMLElement>(scelta)];
    if (!celle.length) return;
    const qui =
      celle.find((c) => ultima.current !== null && chiave(c) === ultima.current) ??
      celle.find((c) => c.getAttribute("aria-pressed") === "true") ??
      celle[0];
    for (const c of celle) c.tabIndex = c === qui ? 0 : -1;
  });

  const onFocus = (e: FocusEvent<T>) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>(cella);
    if (!c || !ref.current?.contains(c)) return;
    ultima.current = chiave(c);
    for (const x of ref.current.querySelectorAll<HTMLElement>(scelta)) x.tabIndex = x === c ? 0 : -1;
  };

  const onKeyDown = (e: KeyboardEvent<T>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || nativi.includes(e.key) || (attiva && !attiva())) return;
    const box = ref.current;
    const c = (e.target as HTMLElement).closest<HTMLElement>(cella);
    if (!c || !box || !box.contains(c)) return;
    // le righe, nell'ordine in cui compaiono
    const gruppi = new Map<unknown, HTMLElement[]>();
    for (const x of box.querySelectorAll<HTMLElement>(scelta)) {
      const g = x.dataset.fila ?? x.closest("[data-riga]") ?? box;
      gruppi.set(g, [...(gruppi.get(g) ?? []), x]);
    }
    const righe = [...gruppi.values()];
    const r = righe.findIndex((x) => x.includes(c));
    if (r < 0) return;
    const riga = righe[r];
    const col = riga.indexOf(c);
    const salto = e.shiftKey ? 4 : 1;
    let dove: HTMLElement | undefined;
    if (e.key === "ArrowRight") dove = riga[Math.min(col + salto, riga.length - 1)];
    else if (e.key === "ArrowLeft") dove = riga[Math.max(col - salto, 0)];
    else if (e.key === "Home") dove = riga[0];
    else if (e.key === "End") dove = riga[riga.length - 1];
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const altra = righe[e.key === "ArrowUp" ? Math.max(r - 1, 0) : Math.min(r + 1, righe.length - 1)];
      const centro = (x: HTMLElement) => {
        const b = x.getBoundingClientRect();
        return b.left + b.width / 2;
      };
      const x0 = centro(c);
      dove = altra.reduce((a, b) => (Math.abs(centro(b) - x0) < Math.abs(centro(a) - x0) ? b : a));
    } else return;
    e.preventDefault();
    e.stopPropagation(); // non arrivano ai pad, allo spostamento delle note, né al valore del cursore
    if (dove && dove !== c) {
      dove.focus();
      dove.scrollIntoView({ block: "nearest", inline: "nearest" });
      onMossa?.(dove, e.key === "ArrowUp" || e.key === "ArrowDown");
    }
  };

  return { ref, onFocus, onKeyDown };
}

"use client";
// Una griglia di caselle (Beat, Roll) come una sola fermata del Tab: dentro ci si muove con le frecce, Home e Fine vanno a
// inizio e fine riga, Invio mette o toglie (il clic del pulsante). Si torna sull'ultima casella dove eri ("roving tabindex").
// Le righe sono gli elementi con data-riga, le caselle quelli con data-cella (un codice unico, per ricordarla); le caselle
// disabilitate (un battito con già 3 accordi) si saltano.
import { useEffect, useRef, type FocusEvent, type KeyboardEvent } from "react";

type Mossa = (cella: HTMLElement, verticale: boolean) => void;

export function useGriglia<T extends HTMLElement = HTMLDivElement>(attiva: () => boolean = () => true, onMossa?: Mossa) {
  const ref = useRef<T>(null);
  const ultima = useRef<string | null>(null);

  // dopo ogni render: una sola casella con tabIndex 0 (quella di prima, se c'è ancora, o la prima accesa, o la prima)
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const celle = [...box.querySelectorAll<HTMLElement>("[data-cella]:not(:disabled)")];
    if (!celle.length) return;
    const scelta =
      celle.find((c) => c.dataset.cella === ultima.current) ?? celle.find((c) => c.getAttribute("aria-pressed") === "true") ?? celle[0];
    for (const c of celle) c.tabIndex = c === scelta ? 0 : -1;
  });

  const onFocus = (e: FocusEvent<T>) => {
    const c = (e.target as HTMLElement).closest<HTMLElement>("[data-cella]");
    if (!c || !ref.current) return;
    ultima.current = c.dataset.cella ?? null;
    for (const x of ref.current.querySelectorAll<HTMLElement>("[data-cella]")) x.tabIndex = x === c ? 0 : -1;
  };

  const onKeyDown = (e: KeyboardEvent<T>) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !attiva()) return;
    const c = (e.target as HTMLElement).closest<HTMLElement>("[data-cella]");
    const box = ref.current;
    if (!c || !box) return;
    const righe = [...box.querySelectorAll<HTMLElement>("[data-riga]")].map((r) => [...r.querySelectorAll<HTMLElement>("[data-cella]")]);
    const r = righe.findIndex((x) => x.includes(c));
    if (r < 0) return;
    const col = righe[r].indexOf(c);
    const salto = e.shiftKey ? 4 : 1; // Maiusc: un battito
    let dove: HTMLElement | undefined;
    if (e.key === "ArrowRight") dove = righe[r][Math.min(col + salto, righe[r].length - 1)];
    else if (e.key === "ArrowLeft") dove = righe[r][Math.max(col - salto, 0)];
    else if (e.key === "Home") dove = righe[r][0];
    else if (e.key === "End") dove = righe[r][righe[r].length - 1];
    else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      const riga = righe[e.key === "ArrowUp" ? Math.max(r - 1, 0) : Math.min(r + 1, righe.length - 1)];
      dove = riga[Math.min(col, riga.length - 1)];
    } else return;
    e.preventDefault();
    e.stopPropagation(); // non arrivano ai pad né allo spostamento delle note selezionate
    if (dove && dove !== c) {
      dove.focus();
      onMossa?.(dove, e.key === "ArrowUp" || e.key === "ArrowDown");
    }
  };

  return { ref, onFocus, onKeyDown };
}

"use client";

import { useEffect } from "react";

// Col dito i cursori del browser (input range) saltano dove appoggi il dito, anche quando volevi solo scorrere la pagina:
// il valore cambia appena tocchi, e solo dopo il browser capisce che stai scorrendo e annulla il tocco (pointercancel).
// Qui, per tutti i cursori del sito, se il tocco viene annullato il valore torna com'era (e React lo sa, con un evento input).
export function CursoriDito() {
  useEffect(() => {
    const before = new Map<number, { el: HTMLInputElement; value: string }>();
    const down = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      const el = e.target instanceof Element ? e.target.closest<HTMLInputElement>('input[type="range"]') : null;
      if (el) before.set(e.pointerId, { el, value: el.value });
    };
    const cancel = (e: PointerEvent) => {
      const b = before.get(e.pointerId);
      before.delete(e.pointerId);
      if (!b || b.el.value === b.value) return;
      // il setter nativo: React tiene il suo valore e ignorerebbe un value assegnato direttamente
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(b.el, b.value);
      b.el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const end = (e: PointerEvent) => before.delete(e.pointerId);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointercancel", cancel, true);
    document.addEventListener("pointerup", end, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointercancel", cancel, true);
      document.removeEventListener("pointerup", end, true);
    };
  }, []);
  return null;
}

"use client";

// I pannelli a finestra (role="dialog") con la tastiera: quando si aprono il focus entra nel pannello, Tab gira solo
// lì dentro, e quando si chiudono il focus torna al pulsante che li ha aperti (prima tornava in cima alla pagina).
// Esc lo gestisce ogni pannello (alcuni non si chiudono mentre registrano).

import { useEffect, useRef } from "react";

const FOCUSABILI =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const visibili = (box: HTMLElement) =>
  Array.from(box.querySelectorAll<HTMLElement>(FOCUSABILI)).filter((el) => el.getClientRects().length > 0);

// l'ultimo elemento con il focus fuori dai pannelli: serve quando un pannello prende il focus da solo appena nasce
// (autoFocus), prima che l'effetto qui sotto possa leggere chi l'ha aperto
let fuori: HTMLElement | null = null;
if (typeof document !== "undefined")
  document.addEventListener("focusin", (e) => {
    if (e.target instanceof HTMLElement && !e.target.closest('[role="dialog"]')) fuori = e.target;
  });

export function useDialogo<T extends HTMLElement = HTMLDivElement>(open = true) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const box = ref.current;
    if (!box) return;
    const a0 = document.activeElement;
    const opener = a0 instanceof HTMLElement && a0 !== document.body && !box.contains(a0) ? a0 : fuori;
    // un pannello che mette già il focus da sé (per esempio sul testo da scrivere) vince
    if (!box.contains(document.activeElement)) {
      const primo = visibili(box)[0];
      if (primo) primo.focus({ preventScroll: true });
      else {
        box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }
    }
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const els = visibili(box);
      if (!els.length) return;
      const a = document.activeElement;
      const primo = els[0];
      const ultimo = els[els.length - 1];
      if (!box.contains(a)) {
        e.preventDefault();
        primo.focus();
      } else if (e.shiftKey && a === primo) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && a === ultimo) {
        e.preventDefault();
        primo.focus();
      }
    };
    document.addEventListener("keydown", tab);
    return () => {
      document.removeEventListener("keydown", tab);
      // torno al pulsante solo se il focus era nel pannello (o è andato perso con lui), non se l'utente ha cliccato altrove
      const a = document.activeElement;
      if (opener?.isConnected && (!a || a === document.body || box.contains(a) || !a.isConnected)) opener.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}

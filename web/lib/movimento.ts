// Chi nel sistema ha chiesto meno movimento (prefers-reduced-motion) non vede scorrimenti morbidi: la pagina salta lì.
export const MENO_MOVIMENTO = "(prefers-reduced-motion: reduce)";

export function scorrimento(): ScrollBehavior {
  return typeof window !== "undefined" && window.matchMedia(MENO_MOVIMENTO).matches ? "auto" : "smooth";
}

// Misura nel browser il contrasto (WCAG 2) di ogni scritta visibile contro lo sfondo vero dietro di lei.
// Salta: elementi disabilitati (WCAG li esclude), sfondi con immagini o sfumature (non misurabili così), testi trasparenti.
export type Caso = { testo: string; dove: string; colore: string; sfondo: string; rapporto: number; minimo: number };
export function misuraContrasto(): Caso[] {
  const rgba = (s: string): [number, number, number, number] | null => {
    const m = s.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  };
  const mix = (a: number[], b: number[]) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c: number[]) => {
    const v = c.map((x) => {
      x /= 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const hex = (c: number[]) => "#" + c.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("");
  const sfondo = (el: Element): number[] | null => {
    const strati: number[][] = [];
    for (let e: Element | null = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== "none" && !cs.backgroundImage.startsWith("url(")) return null;
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) {
        strati.push(c);
        if (c[3] >= 1) break;
      }
    }
    let base = [14, 12, 20]; // --ds-bg
    for (const s of strati.reverse()) base = mix(s, base);
    return base;
  };
  const casi: Caso[] = [];
  const visti = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const el = n.parentElement;
    if (!el || visti.has(el) || !(n.textContent ?? "").trim()) continue;
    visti.add(el);
    if (el.closest("[disabled], [aria-disabled='true'], [aria-hidden='true'], script, style, noscript")) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden") continue;
    let op = 1;
    for (let e: Element | null = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    if (op < 0.99 && !(globalThis as { conOpacita?: boolean }).conOpacita) continue; // attenuato apposta: a parte
    const fg = rgba(cs.color);
    const bg = sfondo(el);
    if (!fg || !bg || fg[3] === 0) continue;
    const col = mix([fg[0], fg[1], fg[2], fg[3] * op], bg);
    const [a, b] = [lum(col), lum(bg)].sort((x, y) => y - x);
    const rapporto = (a + 0.05) / (b + 0.05);
    const px = parseFloat(cs.fontSize);
    const grande = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700);
    const minimo = grande ? 3 : 4.5;
    const cls = (x: Element) => x.tagName.toLowerCase() + (typeof x.className === "string" && x.className ? "." + x.className.split(" ")[0] : "");
    casi.push({ testo: (n.textContent ?? "").trim().slice(0, 30), dove: `${el.parentElement ? cls(el.parentElement) + " > " : ""}${cls(el)}`, colore: hex(col), sfondo: hex(bg), rapporto: Math.round(rapporto * 100) / 100, minimo });
  }
  return casi;
}

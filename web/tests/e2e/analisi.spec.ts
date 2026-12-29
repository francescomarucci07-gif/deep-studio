// Il percorso FL Studio con dati finti: modulo di caricamento, analisi pronta (con stem e voce) e job in errore.
import { expect, test } from "@playwright/test";
import { apri, errori, type Progetto } from "./aiuto";

const fuori = (W: number) =>
  Array.from(document.querySelectorAll("main *"))
    .filter((el) => {
      if (el.closest(".ds-visually-hidden")) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > W + 1 || r.left < -1);
    })
    .map((el) => (el.textContent ?? "").trim().slice(0, 30));

for (const [w, h] of [[390, 844], [1366, 800]] as const) {
  for (const p of ["nuova", "analisi-errore"] as Progetto[])
    test(`${p} a ${w} px`, async ({ page }) => {
      const err = errori(page);
      await page.setViewportSize({ width: w, height: h });
      await apri(page, p);
      await expect(page.locator("main")).toContainText(p === "nuova" ? "Nuova analisi" : "Riprova");
      expect(await page.evaluate(fuori, w)).toEqual([]);
      expect(err).toEqual([]);
    });

  test(`analisi pronta a ${w} px`, async ({ page }) => {
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "analisi");
    // true peak sopra lo zero con il segno, tempo senza decimali
    await expect(page.locator(".ds-tile", { hasText: "True peak" })).toContainText("+0,3");
    await expect(page.locator(".ds-tile", { hasText: "Tempo" })).toContainText("124 BPM");
    // righe piene: 8 misure in 2 righe (4 sul telefono), le 6 della voce in 1 riga (3 sul telefono)
    const righe = async (sel: string) =>
      new Set(await page.locator(sel).first().locator(".ds-tile").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))).size;
    expect(await righe(".ds-tiles:not(.ds-tiles--6)")).toBe(w >= 600 ? 2 : 4);
    expect(await righe(".ds-tiles--6")).toBe(w >= 900 ? 1 : 3);
    expect(await page.evaluate(fuori, w)).toEqual([]);
    expect(err).toEqual([]);
  });
}

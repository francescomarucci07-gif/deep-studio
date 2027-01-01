// Contrasto dei colori (WCAG 2, livello AA): ogni scritta visibile, anche quelle attenuate, si legge sul suo sfondo vero
// (4,5:1, 3:1 per i testi grandi). Giro: le cinque viste dello studio e le pagine fuori (Il tuo studio, link di ascolto,
// analisi del mix, pagine admin). Se un colore nuovo non passa, la prova dice quale, dove e con che rapporto.
import { expect, test } from "@playwright/test";
import { apri, errori, type Progetto } from "./aiuto";
import { misuraContrasto, type Caso } from "./contrasto-misura";

test("ogni scritta ha abbastanza contrasto con il suo sfondo", async ({ page }) => {
  test.setTimeout(180000);
  const err = errori(page);
  await page.setViewportSize({ width: 1366, height: 800 });
  await page.addInitScript(() => {
    (globalThis as { conOpacita?: boolean }).conOpacita = true;
  });
  const giro: [Progetto, string | null][] = [
    ["starter", "Beat"],
    ["starter", "Roll"],
    ["starter", "Song"],
    ["starter", "Mixer"],
    ["starter", "Auto"],
    ["studio", null],
    ["ascolta", null],
    ["analisi", null],
    ["segnalazioni", null],
    ["consumi", null],
  ];
  const sotto: string[] = [];
  let misurate = 0;
  for (const [p, v] of giro) {
    if (!v || v === "Beat") await apri(page, p);
    if (v) {
      await page.locator(".hw-view", { hasText: v }).click();
      await page.waitForTimeout(300);
    }
    if (v === "Mixer") await page.getByRole("button", { name: "Plugin di Bass" }).click();
    const casi = (await page.evaluate(`(${misuraContrasto.toString()})()`)) as Caso[];
    misurate += casi.length;
    for (const c of casi.filter((c) => c.rapporto < c.minimo)) sotto.push(`${v ?? p}: «${c.testo}» ${c.dove} ${c.colore} su ${c.sfondo} = ${c.rapporto}:1`);
  }
  expect(misurate).toBeGreaterThan(500);
  expect(sotto).toEqual([]);
  expect(err).toEqual([]);
});

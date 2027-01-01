// Zoom del browser al 200% su un portatile da 1366×768: il sito vede circa 683×384 (largo come un tablet, basso come nessun
// telefono). Niente va oltre la larghezza, e il tour resta usabile: scheda in basso e compatta, parte evidenziata sopra la
// scheda e sotto la barra fissa del telefono. Gli scorrimenti sono immediati (meno movimento), così si misura subito.
import { expect, test, type Page } from "@playwright/test";
import { apri, errori, type Progetto } from "./aiuto";

test.use({ deviceScaleFactor: 2 });
test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
});

const largo = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test("al 200% nessuna pagina va oltre la larghezza dello schermo", async ({ page }) => {
  test.setTimeout(120000);
  const err = errori(page);
  await page.setViewportSize({ width: 683, height: 384 });
  const pagine: Progetto[] = ["starter", "studio", "ascolta", "analisi", "nuova", "esercizio", "sample", "consegne", "account"];
  for (const p of pagine) {
    await apri(page, p);
    expect(await largo(page), p).toBeLessThanOrEqual(0);
  }
  for (const u of ["/", "/accedi", "/privacy"]) {
    await page.goto(u);
    expect(await largo(page), u).toBeLessThanOrEqual(0);
  }
  expect(err).toEqual([]);
});

for (const [w, h] of [
  [683, 384],
  [390, 844],
]) {
  test(`tour a ${w}×${h}: scheda in basso, parte evidenziata visibile e non sotto la barra`, async ({ page }) => {
    test.setTimeout(120000);
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "tour");
    await expect(page.locator(".ds-tour-card")).toBeVisible();
    let tappe = 0;
    for (let i = 0; i < 20; i++) {
      tappe++;
      await page.waitForTimeout(250); // la tappa apre la vista e porta la parte sullo schermo
      const m = await page.evaluate(() => {
        const r = (s: string) => document.querySelector(s)?.getBoundingClientRect();
        const spot = r(".ds-tour-spot");
        const barra = r(".hw-salti");
        const card = r(".ds-tour-card")!;
        return { titolo: document.querySelector(".ds-tour-title")?.textContent ?? "", spot: spot && { top: spot.top, bottom: spot.bottom }, barra: barra?.bottom ?? 0, barraTop: barra?.top ?? 0, card: { top: card.top, height: card.height } };
      });
      expect(m.card.height, m.titolo).toBeLessThanOrEqual(h * 0.6);
      if (m.spot) {
        const PAD = 10; // il riquadro è un po' più grande della parte
        expect(m.spot.top + PAD, `${m.titolo}: sotto lo schermo`).toBeLessThan(m.card.top);
        expect(m.spot.bottom, `${m.titolo}: sopra lo schermo`).toBeGreaterThan(0);
        if (m.barraTop <= 0) expect(m.spot.top + PAD, `${m.titolo}: sotto la barra`).toBeGreaterThanOrEqual(m.barra);
      }
      const avanti = page.locator(".ds-tour-next");
      if ((await avanti.textContent())?.trim() === "Fine") break; // l'ultima tappa
      await avanti.click();
    }
    expect(tappe).toBeGreaterThanOrEqual(17);
    expect(err).toEqual([]);
  });
}

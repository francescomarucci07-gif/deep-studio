// Pagina Auto: la matita disegna la curva con un gesto, la gomma toglie i punti, Ctrl+Z annulla tutto il gesto.
import { expect, test } from "@playwright/test";
import { apri, errori, vista } from "./aiuto";

test("matita e gomma: un build del filtro in un gesto, battute saltate riempite, un Ctrl+Z", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  // il centro orizzontale di una battuta e l'altezza di un valore (0 = in basso, 1 = in alto) sul suo cursore
  const punto = async (b: number, u: number) => {
    const r = (await f(b).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height * (1 - u) };
  };
  await page.getByRole("button", { name: "✎ Matita" }).click();
  // dal basso della battuta 1 (filtro chiuso) al centro della battuta 8 (aperto), in due soli movimenti
  const a = await punto(0, 0.02);
  const b = await punto(3, 0.25);
  const c = await punto(7, 0.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y);
  await page.mouse.move(c.x, c.y);
  await page.mouse.up();
  const valori = async () => Promise.all([0, 1, 2, 3, 5, 7, 8].map(async (i) => Number(await f(i).inputValue())));
  const [v0, v1, v2, v3, v5, v7] = await valori();
  expect(v0).toBeLessThan(-0.9);
  expect(v3).toBeCloseTo(-0.5, 1);
  expect(v1).toBeGreaterThan(v0); // le battute in mezzo: in linea retta
  expect(v2).toBeGreaterThan(v1);
  expect(v5).toBeGreaterThan(v3);
  expect(v7).toBe(0); // il centro si aggancia a 0: il filtro si riapre davvero
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(8);
  await expect(page.locator("#auto-target option:checked")).toHaveText("● Master");

  // la gomma toglie i punti dove passa
  await page.getByRole("button", { name: "⌫ Gomma" }).click();
  const g1 = await punto(4, 0.5);
  const g2 = await punto(6, 0.5);
  await page.mouse.move(g1.x, g1.y);
  await page.mouse.down();
  await page.mouse.move(g2.x, g2.y);
  await page.mouse.up();
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(5);

  // un Ctrl+Z annulla tutta la gomma, un altro tutto il disegno
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(8);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(0);
  expect(err).toEqual([]);
});

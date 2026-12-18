// Il dito sul telefono (eventi touch veri di Chromium): Matita, ◠ Curva e selezione sui numeri in Auto, selezione nella Song.
// La pagina non deve scorrere mentre disegni, e il dito che passa sui numeri deve allungare la selezione come il mouse.
import { expect, test, type Page } from "@playwright/test";
import { apri, errori } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

async function dito(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return async (x0: number, y0: number, x1: number, y1: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= 8; i++)
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
}
const centro = (b: { x: number; y: number; width: number; height: number }) => [b.x + b.width / 2, b.y + b.height / 2] as const;

test("Auto col dito: la Matita disegna, ◠ Curva piega, i numeri si selezionano trascinando; la pagina resta ferma", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const trascina = await dito(page);
  await page.locator('[data-panel="auto"]').scrollIntoViewIfNeeded();
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  const box = async (b: number) => (await f(b).boundingBox())!;
  const scroll = () => page.evaluate(() => scrollY);
  // Matita: dal basso della battuta 1 al centro della 4
  await page.getByRole("button", { name: /Matita/ }).click();
  const a = await box(0);
  const d = await box(3);
  const y = await scroll();
  await trascina(a.x + a.width / 2, a.y + a.height - 4, ...centro(d));
  await expect(f(0)).toHaveValue("-1");
  expect(Number(await f(3).inputValue())).toBeGreaterThan(-0.6);
  expect(await scroll()).toBe(y);
  // ◠ Curva: giù sul tratto che sale dalla battuta 1 alla 2 = lenta, poi sale di colpo
  await page.getByRole("button", { name: "◠ Curva" }).click();
  const b1 = await box(1);
  await trascina(b1.x - 10, b1.y + b1.height / 2, b1.x - 10, b1.y + b1.height / 2 + 60);
  expect(await scroll()).toBe(y);
  await page.getByRole("button", { name: "◠ Curva" }).click();
  // il dito che passa sui numeri 1 → 3 seleziona tre battute
  const n = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b}`, exact: true });
  await trascina(...centro((await n(1).boundingBox())!), ...centro((await n(3).boundingBox())!));
  await expect(page.locator(".hw-auto-bar[data-sel='true']")).toHaveCount(3);
  await n(1).click();
  expect(Number(await page.getByRole("slider", { name: "Curva dei tratti selezionati" }).inputValue())).toBeGreaterThan(0.3);
  expect(err).toEqual([]);
});

test("Song col dito: con ⬚ Seleziona il dito seleziona le battute e Filtro… mette il build", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const trascina = await dito(page);
  await page.locator('[data-panel="song"]').scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: "⬚ Seleziona" }).click();
  const bar = (b: number) => page.locator(`.hw-bar-cell[data-bar="${b}"] .hw-bar`);
  await trascina(...centro((await bar(0).boundingBox())!), ...centro((await bar(2).boundingBox())!));
  await expect(page.locator(".hw-bar-cell[data-sel='true']")).toHaveCount(3);
  await page.getByRole("combobox", { name: "Forma del filtro del master sulle battute selezionate" }).selectOption("build");
  await expect(page.locator(".hw-auto-fader").nth(0)).toHaveValue("-0.84");
  expect(err).toEqual([]);
});

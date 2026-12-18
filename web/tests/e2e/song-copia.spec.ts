// Song: selezionare più battute e copiarle, incollarle, duplicarle, svuotarle (come nella Playlist di FL).
import { expect, test } from "@playwright/test";
import { apri, errori, vista } from "./aiuto";

test("copia e incolla nella Song: Ctrl+clic e Maiusc+clic, Ctrl+C/V/D, Canc, Ctrl+Z, il modo Seleziona", async ({ page }) => {
  const err = errori(page);
  await apri(page); // il groove di partenza: A nelle battute 1–4, canzone di 16 battute
  await vista(page, "Song");
  const bar = (b: number) => page.locator(`.hw-bar-cell[data-bar="${b}"] .hw-bar`);
  const slots = () => page.locator(".hw-bar-cell .hw-bar").evaluateAll((els) => els.map((e) => e.getAttribute("data-slot")));
  await expect(page.locator(".hw-bar-cell")).toHaveCount(16);
  // seleziono le battute 1–4 e le copio
  await bar(0).click({ modifiers: ["Control"] });
  await bar(3).click({ modifiers: ["Shift"] });
  await expect(page.locator(".hw-bar-cell[data-sel='true']")).toHaveCount(4);
  await page.keyboard.press("Control+c");
  // incollo alla 15: non ci stanno, la canzone si allunga a 18 battute
  await bar(14).click({ modifiers: ["Control"] });
  await page.keyboard.press("Control+v");
  await expect(page.locator(".hw-bar-cell")).toHaveCount(18);
  expect((await slots()).slice(12)).toEqual(["none", "none", "A", "A", "A", "A"]);
  // Ctrl+D ripete subito dopo: 22 battute
  await page.keyboard.press("Control+d");
  await expect(page.locator(".hw-bar-cell")).toHaveCount(22);
  expect((await slots()).slice(18)).toEqual(["A", "A", "A", "A"]);
  // Canc svuota la selezione (ora le battute 19–22), Ctrl+Z la rimette: un passo per comando
  await page.keyboard.press("Delete");
  expect((await slots()).slice(18)).toEqual(["none", "none", "none", "none"]);
  await page.keyboard.press("Control+z");
  expect((await slots()).slice(18)).toEqual(["A", "A", "A", "A"]);
  await page.keyboard.press("Escape");
  await expect(page.locator(".hw-bar-cell[data-sel='true']")).toHaveCount(0);
  // con Seleziona acceso il clic non dipinge: trascino sulle battute 1–2 e le svuoto con il pulsante
  await page.getByRole("button", { name: "⬚ Seleziona" }).click();
  const a = (await bar(0).boundingBox())!;
  const b = (await bar(1).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".hw-bar-cell[data-sel='true']")).toHaveCount(2);
  expect((await slots()).slice(0, 4)).toEqual(["A", "A", "A", "A"]);
  await page.getByRole("button", { name: "Svuota", exact: true }).click();
  expect((await slots()).slice(0, 4)).toEqual(["none", "none", "A", "A"]);
  // spento Seleziona, il clic torna a dipingere
  await page.getByRole("button", { name: "⬚ Seleziona" }).click();
  await bar(0).click();
  expect((await slots())[0]).toBe("A");
  expect(err).toEqual([]);
});

test("+ Automazioni: il build del filtro viaggia con i pattern, Svuota lo toglie; spento resta dov'è", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  // un build del filtro del master sulle battute 2–4
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  await f(1).fill("-0.8");
  await f(3).fill("0");
  await vista(page, "Song");
  const bar = (b: number) => page.locator(`.hw-bar-cell[data-bar="${b}"] .hw-bar`);
  const slots = () => page.locator(".hw-bar-cell .hw-bar").evaluateAll((els) => els.map((e) => e.getAttribute("data-slot")));
  await page.getByRole("button", { name: "+ Automazioni" }).click();
  await bar(0).click({ modifiers: ["Control"] });
  await bar(3).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  await expect(page.locator(".hw-song-sel")).toContainText("con le automazioni");
  await bar(8).click({ modifiers: ["Control"] });
  await page.keyboard.press("Control+v");
  expect((await slots()).slice(8, 12)).toEqual(["A", "A", "A", "A"]);
  await vista(page, "Auto");
  expect(Number(await f(9).inputValue())).toBe(-0.8);
  expect(Number(await f(11).inputValue())).toBe(0);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(4);
  // Svuota con + Automazioni: via pattern e punti delle battute 9–12
  await vista(page, "Song");
  await page.getByRole("button", { name: "Svuota", exact: true }).click();
  expect((await slots()).slice(8, 12)).toEqual(["none", "none", "none", "none"]);
  await vista(page, "Auto");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(2);
  // spento: Svuota toglie solo i pattern, il build delle battute 2–4 resta
  await vista(page, "Song");
  await page.getByRole("button", { name: "+ Automazioni" }).click();
  await bar(0).click({ modifiers: ["Control"] });
  await bar(3).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Delete");
  expect((await slots()).slice(0, 4)).toEqual(["none", "none", "none", "none"]);
  await vista(page, "Auto");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(2);
  expect(err).toEqual([]);
});

test("forma del filtro dalla Song: Build sulle battute 5–8, poi in Auto c'è la salita con la curva; Ctrl+Z la toglie", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Song");
  const bar = (b: number) => page.locator(`.hw-bar-cell[data-bar="${b}"] .hw-bar`);
  const menu = page.getByRole("combobox", { name: "Forma del filtro del master sulle battute selezionate" });
  await expect(menu).toBeDisabled(); // senza selezione
  await bar(4).click({ modifiers: ["Control"] });
  await bar(7).click({ modifiers: ["Shift"] });
  await menu.selectOption("build");
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  expect(Number(await f(4).inputValue())).toBeCloseTo(-0.84, 2); // chiuso all'inizio del build
  await expect(page.locator('.hw-auto-bar[data-point="true"]')).toHaveCount(2); // battuta 5 e battuta 8 (ultimo battito)
  await page.getByRole("button", { name: "Seleziona la battuta 5", exact: true }).click();
  await expect(page.getByRole("slider", { name: "Curva dei tratti selezionati" })).toHaveValue("0.6");
  await page.keyboard.press("Escape");
  await vista(page, "Song");
  await page.keyboard.press("Control+z");
  await vista(page, "Auto");
  await expect(page.locator('.hw-auto-bar[data-point="true"]')).toHaveCount(0);
  expect(err).toEqual([]);
});

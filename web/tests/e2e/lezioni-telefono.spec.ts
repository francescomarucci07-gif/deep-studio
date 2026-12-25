// La lezione 10 (Le automazioni) tutta col dito, al telefono, con eventi touch veri: nessuna scorciatoia da tastiera, niente
// Maiusc; a ogni passo che cambia vista la pagina porta quella vista in cima, sopra la scheda della lezione (prima la
// griglia di Auto restava sotto la scheda e il dito toccava la scheda).
import { expect, test } from "@playwright/test";
import { apri, centro, dito, errori } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("lezione 10 col dito: Matita, Curva, Copia e Incolla, Battiti, Forma, coda di delay, Auto filter, Cutoff, Play", async ({ page }) => {
  test.setTimeout(90000);
  const err = errori(page);
  await apri(page);
  const { trascina, tocca } = await dito(page);
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  const scheda = page.locator(".ds-lesson");
  // un tocco al centro di un elemento (portato nello schermo solo se non c'è), e il dito non deve finire sulla scheda
  const tap = async (l: ReturnType<typeof page.locator>, fx = 0.5, fy = 0.5) => {
    // il tempo di spostare il dito sul pulsante: un tocco entro ~0,15 s dalla fine di un trascinamento il browser non lo
    // trasforma in clic (lo prende per la coda del gesto di prima)
    await page.waitForTimeout(250);
    await l.scrollIntoViewIfNeeded();
    const b = (await l.boundingBox())!;
    const x = b.x + b.width * fx;
    const y = b.y + b.height * fy;
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".ds-lesson"), [x, y]), "il dito tocca la scheda della lezione").toBe(false);
    await tocca(x, y);
    await page.waitForTimeout(150);
  };
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  const num = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b + 1}`, exact: true });
  const pannello = page.locator('[data-panel="auto"]');
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Le automazioni" }).click();
  await expect(titolo).toHaveText(/1\/9/);
  // la griglia di Auto è salita sopra la scheda (scorrimento morbido: aspetto che si fermi)
  const fermo = async () => {
    let y = -1;
    await expect.poll(async () => { const prima = y; y = await page.evaluate(() => scrollY); return y === prima; }, { intervals: [150] }).toBe(true);
  };
  await fermo();
  await expect.poll(async () => (await f(0).boundingBox())!.y + (await f(0).boundingBox())!.height).toBeLessThan((await scheda.boundingBox())!.y);
  // 1. Matita: dal basso della battuta 5 al centro della 8
  await tap(pannello.getByRole("button", { name: /Matita/ }));
  const a = (await f(4).boundingBox())!;
  const b = (await f(7).boundingBox())!;
  await trascina(a.x + a.width / 2, a.y + a.height - 3, b.x + b.width / 2, b.y + b.height / 2);
  await expect(titolo).toHaveText(/2\/9/);
  await tap(pannello.getByRole("button", { name: /Matita/ }));
  // 2. Curva: un tocco sul numero 5, poi il cursore trascinato a destra
  await tap(num(4));
  const c = (await page.getByRole("slider", { name: "Curva dei tratti selezionati" }).boundingBox())!;
  await trascina(...centro(c), c.x + c.width - 2, c.y + c.height / 2);
  await expect(titolo).toHaveText(/3\/9/);
  // 3. copia: trascino sui numeri 5→8, Copia, tocco il 13, Incolla
  await trascina(...centro((await num(4).boundingBox())!), ...centro((await num(7).boundingBox())!));
  await tap(pannello.getByRole("button", { name: "Copia", exact: true }));
  await tap(num(12));
  await tap(pannello.getByRole("button", { name: "Incolla", exact: true }));
  await expect(titolo).toHaveText(/4\/9/);
  // 4. il taglio: griglia Battiti, un tocco in basso sul 4° battito della battuta 8
  await tap(pannello.getByRole("button", { name: "Battiti", exact: true }));
  await tap(page.getByRole("slider", { name: /^Battuta 8, battito 4: filtro/ }), 0.5, 0.95);
  await expect(titolo).toHaveText(/5\/9/);
  await tap(pannello.getByRole("button", { name: "Battute", exact: true }));
  // 5. la pompa: Volume, Chords, trascino sui numeri 2→3, Forma → Pompa
  await tap(pannello.locator(".hw-btn", { hasText: "Volume" }));
  await page.locator("#auto-target").selectOption("chords");
  await num(1).scrollIntoViewIfNeeded(); // la griglia era scorsa fino alla battuta 13: si torna all'inizio
  await page.waitForTimeout(250);
  await trascina(...centro((await num(1).boundingBox())!), ...centro((await num(2).boundingBox())!));
  await page.waitForTimeout(250);
  await page.getByRole("combobox", { name: "Forma sulle battute selezionate" }).selectOption("pompa");
  await expect(titolo).toHaveText(/6\/9/);
  // 6. la coda di delay del lead: due tocchi, basso sulla 7 e alto sulla 8
  await tap(pannello.locator(".hw-btn", { hasText: "Send" }));
  await page.locator("#auto-target").selectOption("lead");
  await page.locator("#auto-send").selectOption("dly");
  await tap(f(6), 0.5, 0.97);
  await tap(f(7), 0.5, 0.1);
  await expect(titolo).toHaveText(/7\/9/);
  // 7. Mixer (la pagina ci arriva da sola): FX di Chords, Auto filter, Depth a 0 trascinando la manopola in giù
  await fermo();
  await tap(page.getByRole("button", { name: "Plugin di Chords", exact: true }));
  await page.locator("#slot-0").selectOption("autofilter");
  const depth = page.locator(".hw-rack").getByRole("slider", { name: /^Depth/ });
  await depth.scrollIntoViewIfNeeded();
  const d = (await depth.boundingBox())!;
  await trascina(...centro(d), d.x + d.width / 2, d.y + d.height / 2 + 220);
  await expect(depth).toHaveAttribute("aria-valuenow", "0");
  await expect(titolo).toHaveText(/8\/9/);
  // 8. di nuovo in Auto: Plugin (l'Auto filter di Chords, Cutoff), basso sulla 1 e alto sulla 8
  await fermo();
  await tap(pannello.locator(".hw-btn", { hasText: "Plugin" }));
  await tap(f(0), 0.5, 0.97);
  await tap(f(7), 0.5, 0.05);
  await expect(titolo).toHaveText(/9\/9/);
  // 9. Song e Play
  await tap(page.locator(".hw-pat-song").first());
  await tap(page.getByRole("button", { name: /Play/ }).first());
  await expect(page.locator(".ds-lesson")).toContainText("Lezione finita");
  await tap(page.getByRole("button", { name: /Stop/ }).first());
  expect(err).toEqual([]);
});

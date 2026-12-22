// Impara: il tour guidato e le lezioni che vanno avanti da sole quando fai il passo.
import { expect, test } from "@playwright/test";
import { TOUR } from "../../lib/daw/tour";
import { apri, errori } from "./aiuto";

for (const [w, h, tappe] of [[1366, 650, 18], [390, 844, 18]] as const) {
  test(`tour a ${w}x${h}: parte da solo, ${tappe} tappe dentro lo schermo, poi non riparte`, async ({ page }) => {
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "tour");
    const card = page.locator(".ds-tour-card");
    await expect(card).toBeVisible();
    const viste: string[] = [];
    const stage = page.locator(".console-stage");
    let prima = "";
    for (let n = 0; n < tappe; n++) {
      // aspetto che la tappa sia cambiata davvero (dopo Avanti il titolo vecchio resta per un attimo) e che la sua vista sia aperta
      const chi = card.locator(".ds-tour-who");
      await expect(chi).not.toHaveText(prima);
      prima = ((await chi.textContent()) ?? "").trim();
      expect(prima).toContain(`tappa ${n + 1} di ${tappe}`);
      const titolo = ((await card.locator(".ds-tour-title").textContent()) ?? "").trim();
      const k = TOUR.findIndex((t) => t.title === titolo);
      expect(!!TOUR[k].wide && w < 1000, `${titolo}: solo sul computer`).toBe(false);
      expect(!!TOUR[k].narrow && w >= 1000, `${titolo}: solo sul telefono`).toBe(false);
      if (TOUR[k].view) await expect(stage).toHaveAttribute("data-view", TOUR[k].view!);
      const b = (await card.boundingBox())!;
      expect(b.x >= 0 && b.y >= 0 && b.x + b.width <= w + 1 && b.y + b.height <= h + 1, `tappa ${n + 1} dentro lo schermo`).toBe(true);
      viste.push((await stage.getAttribute("data-view"))!);
      await card.locator(".ds-tour-next").click();
    }
    await expect(card).toBeHidden();
    expect(new Set(viste)).toEqual(new Set(["beat", "roll", "song", "mixer", "auto"]));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    await expect(card).toBeHidden();
    if (w >= 1000) {
      await page.getByRole("button", { name: "Impara", exact: true }).first().click();
      await page.locator(".ds-learn-list button", { hasText: "Tour dello studio" }).click();
      await expect(card).toBeVisible();
    }
    expect(err).toEqual([]);
  });
}

test("lezione 1: parte da un pattern vuoto e va avanti da sola a ogni passo", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  expect((await page.locator(".ds-learn-list strong").allInnerTexts()).map((t) => t.trim())).toEqual([
    "Tour dello studio",
    "1. Il primo groove",
    "2. La bassline",
    "3. Accordi e melodia",
    "4. Costruisci la canzone",
    "5. Build, drop e mix",
    "6. Il mixer e i bus",
    "7. Il low end: kick e basso",
    "8. Il tuo primo sample",
    "9. Registra la tua voce",
    "10. Le automazioni",
  ]);
  await page.locator(".ds-learn-list button", { hasText: "Il primo groove" }).click();
  const card = page.locator(".ds-lesson");
  const titolo = card.locator(".ds-lesson-title");
  await expect(titolo).toHaveText(/1\/5/);
  await expect(page.locator('[data-panel="beat"] .hw-title')).toHaveText(/pattern B/i);
  await expect(card).toContainText("Ti ho aperto il pattern B, vuoto");

  const k = (d: string, i: number) => page.locator(`[data-panel="beat"] [data-row="${d}"] .hw-key`).nth(i);
  for (const i of [0, 4, 8, 12]) await k("kick", i).click();
  await expect(titolo).toHaveText(/2\/5/);
  for (const i of [4, 12]) await k("clap", i).click();
  await expect(titolo).toHaveText(/3\/5/);
  for (const i of [2, 6, 10, 14]) await k("hat", i).click();
  await expect(titolo).toHaveText(/4\/5/);
  await page.keyboard.press("Space");
  await expect(titolo).toHaveText(/5\/5/);
  await page.keyboard.press("Space");

  await card.getByRole("button", { name: "Suggerimento" }).click();
  await expect(card.locator(".ds-lesson-hint")).toContainText("Swing");
  await card.getByRole("button", { name: "Salta" }).click();
  await expect(card).toContainText("Lezione finita!");
  await card.getByRole("button", { name: "Chiudi" }).click();

  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await expect(page.locator(".ds-learn-list strong").nth(1)).toContainText("✓ fatta");
  await page.locator(".ds-learn-list button", { hasText: "La bassline" }).click();
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "roll");
  await expect(page.locator('[data-panel="roll"] .hw-title')).toHaveText(/bass/i);
  await card.getByRole("button", { name: "Chiedi al coach" }).click();
  await expect(page.locator(".console-coach")).toContainText('Sono alla lezione "La bassline"');
  await titolo.click();
  await expect(card).toHaveAttribute("data-small", "true");
  expect(err).toEqual([]);
});

test("lezione 6, il mixer e i bus: apre il Mixer e va avanti con il mute del bus Drums durante il Play", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Il mixer e i bus" }).click();
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await expect(titolo).toHaveText(/1\/6/);
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "mixer");
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Mute del bus Drums" }).click();
  await expect(titolo).toHaveText(/2\/6/);
  await page.getByRole("button", { name: "Mute del bus Drums" }).click();
  await page.getByLabel("Volume del bus Drums").fill("0.5");
  await expect(titolo).toHaveText(/3\/6/);
  await page.keyboard.press("Space");
  await page.locator(".hw-strip--newbus").click();
  await expect(titolo).toHaveText(/4\/6/);
  expect(err).toEqual([]);
});

test("lezione 7, il low end: apre il Roll sul basso, Sub fa andare avanti e porta al Mixer", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Il low end" }).click();
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await expect(titolo).toHaveText(/1\/7/);
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "roll");
  // in questo passo la scheda sta in alto: il pannello Bass synth in basso resta libero
  await expect(page.locator(".ds-lesson")).toHaveAttribute("data-top", "true");
  await page.getByRole("button", { name: "Sub", exact: true }).click();
  await expect(titolo).toHaveText(/2\/7/);
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "mixer");
  expect(err).toEqual([]);
});

test("lezione 10, le automazioni: apre Auto, il build del filtro con la curva, copiato con Ctrl+C/Ctrl+V, il taglio su un battito, la pompa con Forma e la coda di delay fanno andare avanti", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Le automazioni" }).click();
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await expect(titolo).toHaveText(/1\/9/);
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  await f(4).fill("-0.8");
  await expect(titolo).toHaveText(/1\/9/); // un punto solo non è ancora un build
  await f(7).fill("0");
  await expect(titolo).toHaveText(/2\/9/);
  // la curva del build: seleziono la battuta 5 e porto la Curva verso destra
  const num = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b + 1}`, exact: true });
  await num(4).click();
  await page.getByRole("slider", { name: "Curva dei tratti selezionati" }).fill("0.6");
  await expect(titolo).toHaveText(/3\/9/);
  // seleziono le battute 5–8 trascinando sui numeri, copio e incollo alla 13
  await num(4).click();
  await num(7).click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+c");
  await num(12).click();
  await page.keyboard.press("Control+v");
  await expect(titolo).toHaveText(/4\/9/);
  expect(Number(await f(15).inputValue())).toBe(0);
  // il taglio: griglia Battiti, un punto sul 4° battito della battuta 8
  await page.getByRole("button", { name: "Battiti", exact: true }).click();
  await page.getByRole("slider", { name: /^Battuta 8, battito 4: filtro/ }).fill("-1");
  await expect(titolo).toHaveText(/5\/9/);
  await page.getByRole("button", { name: "Battute", exact: true }).click();
  const pannello = page.locator('[data-panel="auto"]');
  // la pompa: Volume, Chords, battute 2 e 3, Forma → Pompa
  await pannello.locator(".hw-btn", { hasText: "Volume" }).click();
  await page.locator("#auto-target").selectOption("chords");
  await num(1).click();
  await num(2).click({ modifiers: ["Shift"] });
  await page.getByRole("combobox", { name: "Forma sulle battute selezionate" }).selectOption("pompa");
  await expect(titolo).toHaveText(/6\/9/);
  await page.keyboard.press("Escape");
  await pannello.locator(".hw-btn", { hasText: "Send" }).click();
  await page.locator("#auto-target").selectOption("lead");
  await page.locator("#auto-send").selectOption("dly");
  await f(6).fill("0");
  await f(7).fill("0.7");
  await expect(titolo).toHaveText(/7\/9/);
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "mixer");
  expect(err).toEqual([]);
});

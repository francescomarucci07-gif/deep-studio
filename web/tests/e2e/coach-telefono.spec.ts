// Il telefono: lo studio è una colonna lunga (più di 8000 px). La barra in cima (Salti) porta a ogni vista e alla chat con
// un tocco e si accende sulla vista che stai guardando, e ▶/■ fa suonare da ogni vista; "Chiedi al coach" della lezione scende da solo alla risposta, con la
// scheda ridotta che non la copre.
import { expect, test } from "@playwright/test";
import { apri, centro, dito, errori } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

// un elemento è tutto nello schermo e niente gli sta sopra (scheda della lezione, barra)
const libero = (page: import("@playwright/test").Page, sel: string) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel)!;
    const r = el.getBoundingClientRect();
    const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return r.top >= 0 && r.bottom <= innerHeight && !!e && el.contains(e);
  }, sel);

test("la barra in cima porta a ogni vista e alla chat, e si accende su quella che guardi", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { tocca } = await dito(page);
  const bar = page.locator(".hw-salti");
  for (const [v, sel] of [["Auto", '[data-panel="auto"]'], ["Roll", '[data-panel="roll"]'], ["Coach", ".console-coach"], ["Mixer", '[data-panel="mixer"]']]) {
    await page.waitForTimeout(250);
    await tocca(...centro((await bar.getByRole("button", { name: v, exact: true }).boundingBox())!));
    // la vista si ferma subito sotto la barra, che resta in cima
    await expect.poll(() => page.locator(sel).evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBe(52);
    expect((await bar.boundingBox())!.y).toBe(0);
    await expect(bar.locator('[aria-current="true"]')).toHaveText(v);
  }
  // ▶ nella barra: suona da qui (siamo nel Mixer), il Play in alto è acceso; ■ ferma
  const play = bar.getByRole("button", { name: "Play del pattern" });
  await page.waitForTimeout(250);
  await tocca(...centro((await play.boundingBox())!));
  await expect(page.locator(".hw-btn--play")).toHaveAttribute("aria-pressed", "true");
  await expect(bar.getByRole("button", { name: "Stop" })).toHaveText("■");
  await page.screenshot({ path: test.info().outputPath("barra-play.png") });
  await page.waitForTimeout(250);
  await tocca(...centro((await bar.getByRole("button", { name: "Stop" }).boundingBox())!));
  await expect(page.locator(".hw-btn--play")).toHaveAttribute("aria-pressed", "false");
  await expect(bar.getByRole("button", { name: "Play del pattern" })).toBeVisible();
  // nella chat si scrive e si manda col dito
  await bar.getByRole("button", { name: "Coach", exact: true }).click();
  await expect.poll(() => libero(page, ".console-coach textarea")).toBe(true);
  await page.waitForTimeout(600);
  await tocca(...centro((await page.locator(".console-coach textarea").boundingBox())!));
  await page.keyboard.type("Come faccio un build?");
  await page.waitForTimeout(250);
  await tocca(...centro((await page.locator(".console-coach").getByRole("button", { name: /Invia/ }).boundingBox())!));
  await expect(page.locator(".console-coach .ds-chat")).toContainText("Ok, ti spiego.");
  expect(err).toEqual([]);
});

test("Chiedi al coach della lezione scende alla risposta, la scheda diventa una pillola", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "La bassline" }).click();
  const scheda = page.locator(".ds-lesson");
  await scheda.getByRole("button", { name: "Chiedi al coach" }).click();
  await expect(scheda).toHaveAttribute("data-small", "true");
  await expect(page.locator(".console-coach .ds-chat")).toContainText('Sono alla lezione "La bassline"');
  await expect(page.locator(".console-coach .ds-chat .ds-chat-msg").last()).toContainText("Ok, ti spiego.");
  await expect.poll(() => libero(page, ".console-coach .ds-chat .ds-chat-msg:last-child")).toBe(true);
  await expect.poll(() => libero(page, ".console-coach textarea")).toBe(true);
  expect(err).toEqual([]);
});

test("le spiegazioni lunghe di Song e Auto stanno su tre righe, Leggi tutto le apre", async ({ page }) => {
  await apri(page);
  const { tocca } = await dito(page);
  for (const v of ["song", "auto"]) {
    const s = page.locator(`[data-panel="${v}"] .hw-spiega`);
    await s.scrollIntoViewIfNeeded();
    const corta = (await s.boundingBox())!.height;
    expect(corta).toBeLessThan(100);
    await page.waitForTimeout(250);
    await tocca(...centro((await s.getByRole("button", { name: /Leggi tutto/ }).boundingBox())!));
    await expect(s.getByRole("button", { name: /Meno/ })).toBeVisible();
    expect((await s.boundingBox())!.height).toBeGreaterThan(corta + 80);
  }
});

test("sul computer la barra del telefono non c'è e le spiegazioni sono intere", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await apri(page);
  await expect(page.locator(".hw-salti")).toBeHidden();
  await expect(page.locator(".hw-spiega-altro").first()).toBeHidden();
});

// Tasti rapidi: il tasto ? (o il pulsante ⌨) apre l'elenco delle scorciatoie; Esc lo chiude.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

test("tasti rapidi: ? apre il pannello, ci sono i pad e il Roll, Esc chiude; anche dal Roll e dal pulsante", async ({ page }) => {
  const err = errori(page);
  await page.setViewportSize({ width: 1366, height: 800 });
  await apri(page);
  const pannello = page.getByRole("dialog", { name: "Tasti rapidi" });
  await page.keyboard.press("?");
  await expect(pannello).toBeVisible();
  await expect(pannello.getByRole("region", { name: "Ovunque" })).toContainText("Play / Stop");
  // i pad vengono da PADS: Kick sullo Z
  await expect(pannello.getByRole("region", { name: "Pad (fuori dal Roll)" }).locator("dl > div").first()).toHaveText(/^Z\s*Kick$/);
  // al computer (800 px di altezza) sta tutto senza scorrere
  expect(await pannello.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(pannello.getByRole("region", { name: "Roll", exact: true })).toContainText("seleziona tutto");
  const b = (await pannello.boundingBox())!;
  expect(b.y >= 0 && b.y + b.height <= 800 + 1).toBe(true);
  await page.keyboard.press("Escape");
  await expect(pannello).toBeHidden();
  // nel Roll le lettere sono note, ma ? apre lo stesso il pannello
  await page.locator(".hw-views").getByRole("button", { name: "Roll" }).click();
  await page.keyboard.press("?");
  await expect(pannello).toBeVisible();
  await pannello.getByRole("button", { name: "Chiudi" }).click();
  await expect(pannello).toBeHidden();
  await page.getByRole("button", { name: "Tasti rapidi" }).click();
  await expect(pannello).toBeVisible();
  await page.screenshot({ path: "/tmp/claude-0/s/310530117647/scratchpad/tasti.png" });
  expect(err).toEqual([]);
});

test.describe("sul telefono", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test("niente pulsante ⌨ (non c'è tastiera)", async ({ page }) => {
    await apri(page);
    await expect(page.getByRole("button", { name: "Tasti rapidi" })).toBeHidden();
  });
});

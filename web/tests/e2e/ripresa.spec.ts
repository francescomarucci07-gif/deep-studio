// Riprendi da dove eri: riaprendo il progetto tornano il pattern, la vista e la lezione a metà (nel browser, per progetto).
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

test("riaprendo il progetto: stesso pattern, stessa vista, e la lezione si riprende dal passo giusto", async ({ page }) => {
  const err = errori(page);
  await page.setViewportSize({ width: 1366, height: 800 });
  await apri(page);
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Il primo groove" }).click();
  // la prima lezione apre un pattern vuoto (B nel progetto di prova)
  const slot = page.getByRole("group", { name: "Pattern da modificare" }).locator('[aria-pressed="true"]');
  await expect(slot).toHaveText("B");
  for (const i of [0, 4, 8, 12]) await page.locator('[data-panel="beat"] [data-row="kick"] .hw-key').nth(i).click();
  await expect(titolo).toHaveText(/2\/5/);
  await page.locator(".hw-views").getByRole("button", { name: "Mixer" }).click();

  await page.reload({ waitUntil: "networkidle" });
  await expect(page.locator(".hw-views").getByRole("button", { name: "Mixer" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".hw-views").getByRole("button", { name: "Beat" }).click();
  await expect(slot).toHaveText("B");
  const offerta = page.getByRole("region", { name: "Riprendi la lezione" });
  await expect(offerta).toContainText("Il primo groove");
  await expect(offerta).toContainText("passo 2 di 5");
  // anche il menu Impara la segna
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await expect(page.locator(".ds-learn-list button", { hasText: "Il primo groove" })).toContainText("a metà, passo 2/5");
  await page.keyboard.press("Escape"); // Esc chiude il menu Impara
  await expect(page.locator(".ds-learn")).toHaveCount(0);
  await offerta.getByRole("button", { name: "Riprendi" }).click();
  await expect(offerta).toBeHidden();
  await expect(titolo).toHaveText(/2\/5/);
  // ripresa a metà: il pattern resta quello (non ne apre un altro vuoto)
  await expect(slot).toHaveText("B");

  // "No, grazie" la dimentica
  await page.reload({ waitUntil: "networkidle" });
  await offerta.getByRole("button", { name: "No, grazie" }).click();
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await expect(offerta).toBeHidden();
  expect(err).toEqual([]);
});

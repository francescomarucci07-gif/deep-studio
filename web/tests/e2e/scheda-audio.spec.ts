// La scheda audio anche in I miei sample e in Audio → MIDI: 🎚 Scheda audio mostra Ingresso, Canale e livello; la
// registrazione passa dal canale scelto (microfono finto di Chromium: un bip) e la scelta resta per la volta dopo.
import { expect, test } from "@playwright/test";
import { apri, errori, vista } from "./aiuto";

test.use({
  launchOptions: {
    args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    executablePath: process.env.PW_CHROMIUM || undefined,
  },
});

test("I miei sample: scelgo l'ingresso, la barra si muove, registro dal canale 1 e la scelta resta", async ({ page }) => {
  const err = errori(page);
  await apri(page, "sample");
  // la pagina non apre il microfono da sola: i controlli arrivano con il pulsante
  await expect(page.getByLabel("Ingresso", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "🎚 Scheda audio" }).click();
  const ingresso = page.getByLabel("Ingresso", { exact: true });
  await expect.poll(() => ingresso.locator("option").count()).toBeGreaterThan(1);
  const scelto = await ingresso.locator("option").nth(1).getAttribute("value");
  await ingresso.selectOption(scelto!);
  const barra = page.getByRole("meter", { name: "Livello dell'ingresso" });
  await expect.poll(async () => Number(await barra.getAttribute("aria-valuenow")), { timeout: 5000 }).toBeGreaterThan(-50);
  await expect(page.getByRole("button", { name: "Ingresso 1" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "● Registra" }).click();
  await expect(page.getByText(/Registro…/)).toBeVisible();
  // mentre registro la barra legge la registrazione
  await expect.poll(async () => Number(await barra.getAttribute("aria-valuenow")), { timeout: 5000 }).toBeGreaterThan(-50);
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "■ Basta così" }).click();
  await expect(page.locator("audio.ds-sample-player")).toBeVisible({ timeout: 10000 }); // il bip non è silenzio
  await expect(page.getByLabel("Nome")).toHaveValue(/^Registrazione /);

  // alla visita dopo l'ingresso scelto c'è già, senza premere niente
  await page.reload();
  await expect(page.getByLabel("Ingresso", { exact: true })).toHaveValue(scelto!, { timeout: 5000 });
  expect(err).toEqual([]);
});

test("Audio → MIDI nel Roll: 🎚 Scheda audio, registro dall'ingresso scelto e Basic Pitch ascolta", async ({ page }) => {
  test.setTimeout(120_000);
  const err = errori(page);
  await apri(page, "empty");
  await vista(page, "Roll");
  await page.getByRole("group", { name: "Strumento nel piano roll" }).getByRole("button", { name: "Lead", exact: true }).click();
  await page.getByRole("button", { name: "Da audio a note" }).click();
  const dialog = page.getByRole("dialog", { name: /Da audio a note/ });
  await dialog.getByRole("button", { name: "🎚 Scheda audio" }).click();
  await expect.poll(() => dialog.getByLabel("Ingresso", { exact: true }).locator("option").count()).toBeGreaterThan(1);
  const barra = dialog.getByRole("meter", { name: "Livello dell'ingresso" });
  await expect.poll(async () => Number(await barra.getAttribute("aria-valuenow")), { timeout: 5000 }).toBeGreaterThan(-50);
  await dialog.getByRole("button", { name: "● Registra" }).click();
  await expect(dialog).toContainText(/Registro…/);
  await expect(dialog.getByRole("meter", { name: "Livello dell'ingresso" })).toBeVisible();
  await page.waitForTimeout(1500);
  await dialog.getByRole("button", { name: "■ Basta così" }).click();
  await expect(dialog).toContainText(/Ho sentito|Non ho sentito note/, { timeout: 90_000 });
  await expect(dialog).not.toContainText("Non posso usare il microfono");
  expect(err).toEqual([]);
});

// Registrare nella Song: il microfono finto di Chromium (un bip) suona sopra la canzone; allo Stop la registrazione
// diventa un MP3 in I miei sample e una clip alla battuta del marker (database e spazio file finti).
import { expect, test } from "@playwright/test";
import { apri, errori, vista } from "./aiuto";

test.use({
  launchOptions: {
    args: ["--autoplay-policy=no-user-gesture-required", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
    executablePath: process.env.PW_CHROMIUM || undefined,
  },
});

test("● Registra audio: count-in, registro sopra la canzone, diventa una clip", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const caricati: string[] = [];
  let riga: Record<string, unknown> | null = null;
  const righe: Record<string, unknown>[] = [];
  const tolti: string[] = [];
  await page.route("**/storage/v1/object/samples**", (r) => {
    if (r.request().method() === "DELETE") {
      tolti.push(...(r.request().postDataJSON() as { prefixes: string[] }).prefixes);
      return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    }
    caricati.push(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ Key: "samples/x" }) });
  });
  await page.route("**/rest/v1/samples*", (r) => {
    // la lettura della riga della copia intonata (per riscriverla): rispondo con l'ultima riga creata
    if (r.request().method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(righe.slice(-1)) });
    riga = r.request().postDataJSON();
    righe.push(riga!);
    return r.fulfill({ status: 201, contentType: "application/json", body: "" });
  });

  await vista(page, "Song");
  const song = page.locator('[data-panel="song"]');
  await song.getByRole("button", { name: "● Registra audio" }).click();
  const pannello = page.getByRole("dialog", { name: "Registra nella Song" });
  await expect(pannello).toContainText("battuta 1");
  // l'ingresso: l'elenco ha l'ingresso finto di Chromium, la barra si muove con il suo bip
  const ingresso = pannello.getByLabel("Ingresso", { exact: true });
  await expect.poll(() => ingresso.locator("option").count()).toBeGreaterThan(1);
  const scelto = await ingresso.locator("option").nth(1).getAttribute("value");
  await ingresso.selectOption(scelto!);
  expect(await page.evaluate(() => localStorage.getItem("ds-rec-ingresso"))).toBe(scelto);
  const barra = pannello.getByRole("meter", { name: "Livello dell'ingresso" });
  await expect.poll(async () => Number(await barra.getAttribute("aria-valuenow")), { timeout: 5000 }).toBeGreaterThan(-50);
  await expect(pannello.getByRole("button", { name: "Ingresso 1" })).toHaveAttribute("aria-pressed", "true");
  const registra = pannello.getByRole("button", { name: "● Registra" });
  await expect(registra).toBeDisabled(); // prima i diritti
  await pannello.getByLabel(/Suono o canto io/).check();
  await pannello.getByRole("button", { name: "Audio 3" }).click();
  await registra.click();
  await expect(pannello).toContainText(/Registro 0:0[1-9]/, { timeout: 8000 }); // dopo i 4 click
  // mentre registro la barra legge la registrazione
  await expect(pannello.getByRole("meter", { name: "Livello dell'ingresso" })).toBeVisible();
  await page.waitForTimeout(1500);
  await pannello.getByRole("button", { name: "■ Ferma e salva" }).click();

  const clip = page.getByRole("dialog", { name: /Clip audio · Rec battuta 1/ });
  await expect(clip).toBeVisible({ timeout: 10000 });
  await expect(clip.getByRole("button", { name: "Audio 3" })).toHaveAttribute("aria-pressed", "true");
  expect(caricati[0]).toMatch(/\/samples\/00000000-0000-0000-0000-0000000000aa\/[0-9a-f-]{36}\.mp3$/);
  expect(riga).toMatchObject({ nome: expect.stringMatching(/^Rec battuta 1 · /), path: expect.stringMatching(/\.mp3$/) });
  const durata = Number((riga as unknown as { durata: number }).durata);
  expect(durata).toBeGreaterThan(1);
  expect(durata).toBeLessThan(6);
  // l'intonazione: una copia intonata diventa un sample nuovo, la clip passa a quella e ricorda l'originale
  await expect(clip.getByRole("group", { name: /Intonazione/ })).toContainText("non ha una Scala");
  await clip.getByLabel(/Forza/).fill("100");
  await clip.getByRole("button", { name: "Robot" }).click();
  await clip.getByRole("button", { name: "🎯 Intona" }).click();
  await expect(clip.getByRole("status")).toContainText("Fatto", { timeout: 15000 });
  await expect(page.getByRole("dialog", { name: /· intonata$/ })).toBeVisible();
  expect(caricati).toHaveLength(2);
  expect(righe[1]).toMatchObject({ nome: expect.stringMatching(/^Rec battuta 1 · .* · intonata$/), durata });
  await expect(clip.getByRole("group", { name: /Intonazione/ })).toContainText("forza 100%");
  await clip.getByRole("button", { name: "↩ Originale" }).click();
  await expect(page.getByRole("dialog", { name: /Clip audio · Rec battuta 1/ })).not.toHaveAccessibleName(/intonata/);
  await expect(clip.getByRole("button", { name: "🎯 Intona" })).toBeVisible();
  // di nuovo Intona: riscrive la stessa copia (stesso file, nessuna riga nuova in I miei sample)
  await clip.getByLabel(/Forza/).fill("60");
  await clip.getByRole("button", { name: "🎯 Intona" }).click();
  await expect(clip.getByRole("group", { name: /Intonazione/ })).toContainText("forza 60%", { timeout: 15000 });
  expect(caricati).toHaveLength(3);
  expect(caricati[2]).toBe(caricati[1]);
  expect(tolti).toEqual([caricati[1].replace(/^.*\/samples\//, "")]);
  expect(righe).toHaveLength(2);
  await clip.getByRole("button", { name: "↩ Originale" }).click();
  await page.keyboard.press("Escape");
  await expect(song.locator('.hw-clip[data-track="aud3"]').first()).toBeVisible();
  // la canzone è tornata ferma
  await expect(page.getByRole("button", { name: /Play/ }).first()).toBeVisible();
  // il parere sulla canzone misura anche la voce contro il beat
  await page.getByRole("button", { name: "Parere" }).click();
  const misure = page.getByRole("region", { name: "Misure dell'ultimo ascolto" });
  await expect(misure).toBeVisible({ timeout: 30000 });
  await expect(misure.locator(".hw-meas", { hasText: "Voce" })).toContainText(/dB sul beat/);
  expect(err).toEqual([]);
});

// I miei sample: carico un file, lo ascolto, confermo i diritti e lo salvo (database e spazio file finti).
import { expect, test } from "@playwright/test";
import { apri, errori, melodia } from "./aiuto";

test("I miei sample: carica, prepara, chiede i diritti, salva e compare nell'elenco", async ({ page }) => {
  const err = errori(page);
  await apri(page, "sample");
  const caricati: string[] = [];
  let riga: Record<string, unknown> | null = null;
  await page.route("**/storage/v1/object/samples/**", (r) => {
    caricati.push(new URL(r.request().url()).pathname);
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ Key: "samples/x" }) });
  });
  await page.route("**/rest/v1/samples*", (r) => {
    riga = r.request().postDataJSON();
    return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ...riga, created_at: "2026-12-01T11:00:00Z" }) });
  });
  await expect(page.getByText("1/40")).toBeVisible();
  await expect(page.getByText("Clap mio")).toBeVisible();

  // un secondo e mezzo di note, con mezzo secondo di silenzio prima: il silenzio sparisce
  const wav = Buffer.concat([melodia([72, 76, 79], 0.5)]);
  await page.locator('input[type="file"]').setInputFiles({ name: "La mia voce.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.locator("audio.ds-sample-player")).toBeVisible();
  await expect(page.getByLabel("Nome")).toHaveValue("La mia voce");
  await expect(page.getByText(/1,5 s · \d\d KB/)).toBeVisible(); // MP3 128 kbps: ~24 KB (in WAV erano 129)
  const salva = page.getByRole("button", { name: "Salva", exact: true });
  await expect(salva).toBeDisabled(); // prima i diritti
  await page.getByLabel(/Ho i diritti/).check();
  await salva.click();
  await expect(page.getByText("2/40")).toBeVisible();
  await expect(page.locator(".ds-list strong").first()).toHaveText("La mia voce");
  expect(caricati[0]).toMatch(/\/samples\/00000000-0000-0000-0000-0000000000aa\/[0-9a-f-]{36}\.mp3$/);
  expect(riga).toMatchObject({ nome: "La mia voce", bytes: expect.any(Number) });
  expect((riga as unknown as { bytes: number }).bytes).toBeLessThan(40_000);
  expect(Number((riga as unknown as { durata: number }).durata)).toBeCloseTo(1.5, 1);
  expect(err).toEqual([]);
});

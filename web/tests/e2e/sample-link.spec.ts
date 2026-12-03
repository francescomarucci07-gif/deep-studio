// I sample nei link di ascolto (migrazione 0014): creando il link lo studio copia il sample nella cartella del codice e lo
// scrive nella fotografia; togliendo il link le copie si cancellano; il lettore usa la copia pubblica.
import { expect, test } from "@playwright/test";
import { apri, errori, melodia } from "./aiuto";

const CODICE = "AbC123_xyz-ABCDEFGHIJ12";

test("link di ascolto con un sample: copia nella cartella del codice, poi via con Togli il link", async ({ page }) => {
  const err = errori(page);
  await apri(page, "sample-link");
  const copie: Record<string, unknown>[] = [];
  const tolti: string[][] = [];
  const salvati: Record<string, unknown>[] = [];
  await page.route("**/storage/v1/object/copy", (r) => {
    copie.push(r.request().postDataJSON());
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ Key: "x" }) });
  });
  // nella cartella c'è una clip di un vecchio aggiornamento: deve sparire
  await page.route("**/storage/v1/object/list/samples-pubblici", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ name: "clip-vecchia.mp3" }]) }),
  );
  await page.route("**/storage/v1/object/samples-pubblici", (r) => {
    tolti.push(r.request().postDataJSON()?.prefixes ?? []);
    return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await page.route("**/rest/v1/ascolti*", (r) => {
    const req = r.request();
    if (req.method() === "GET") return r.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    if (req.method() === "DELETE") return r.fulfill({ status: 204, body: "" });
    salvati.push(req.postDataJSON());
    return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ codice: CODICE, ascolti: 0, updated_at: "2026-12-02T10:00:00Z" }) });
  });
  await page.locator(".hw-export > .hw-btn").click();
  await page.locator(".hw-export-menu button", { hasText: "Link di ascolto" }).click();
  const dialog = page.getByRole("dialog", { name: "Link di ascolto" });
  await dialog.getByRole("button", { name: "Crea il link" }).click();
  await expect(page.locator("#ds-share-url")).toHaveValue(new RegExp(`/ascolta/${CODICE}$`));
  expect(copie[0]).toMatchObject({
    bucketId: "samples",
    sourceKey: "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav",
    destinationKey: `${CODICE}/smp1.wav`,
    destinationBucket: "samples-pubblici",
  });
  // la clip: due clip della stessa registrazione = una copia sola
  expect(copie).toHaveLength(2);
  expect(copie[1]).toMatchObject({ sourceKey: "00000000-0000-0000-0000-0000000000aa/99999999-9999-9999-9999-999999999999.mp3", destinationKey: `${CODICE}/clip-c0.mp3` });
  expect(tolti[0]).toContain(`${CODICE}/clip-vecchia.mp3`);
  // la fotografia salvata dice dove stanno le copie
  expect(salvati.at(-1)).toMatchObject({
    data: { samples: { smp1: { pub: `${CODICE}/smp1.wav` } }, clips: [{ pub: `${CODICE}/clip-c0.mp3` }, { pub: `${CODICE}/clip-c0.mp3` }] },
  });
  await dialog.getByRole("button", { name: "Togli il link" }).click();
  await expect(dialog.getByRole("button", { name: "Crea il link" })).toBeVisible();
  expect(tolti.at(-1)).toContain(`${CODICE}/smp1.wav`);
  expect(err).toEqual([]);
});

test("il lettore del link scarica le copie pubbliche di sample e clip (gli originali sono privati)", async ({ page }) => {
  const err = errori(page);
  let pubblico = 0;
  let clip = 0;
  await page.route("**/storage/v1/object/public/samples-pubblici/codicediprova12345678/clip-c0.mp3", (r) => {
    clip++;
    // basta che si decodifichi: il lettore lo tratta come MP3 e toglie i primi campioni
    return r.fulfill({ status: 200, contentType: "audio/wav", body: melodia([60], 0.5) });
  });
  await page.route("**/storage/v1/object/sign/samples/**", (r) => r.fulfill({ status: 400, contentType: "application/json", body: '{"error":"not found"}' }));
  await page.route("**/storage/v1/object/public/samples-pubblici/codicediprova12345678/smp1.wav", (r) => {
    pubblico++;
    return r.fulfill({ status: 200, contentType: "audio/wav", body: melodia([72], 0.5) });
  });
  await apri(page, "ascolta-sample");
  await expect.poll(() => pubblico).toBe(1);
  await expect.poll(() => clip).toBe(1);
  await page.getByRole("button", { name: "▶ Ascolta" }).click();
  await expect(page.getByRole("button", { name: "■ Stop" })).toBeVisible();
  await page.getByRole("button", { name: "■ Stop" }).click();
  expect(err).toEqual([]);
});

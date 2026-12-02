// I canali Sample nello studio: scelgo un sample della libreria, compare la riga nel Beat e il canale nel Mixer,
// il file si scarica; tono e "togli dal progetto" (libreria e spazio file finti).
import { expect, test } from "@playwright/test";
import { apri, errori, melodia, scarica, vista, wav } from "./aiuto";

const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";

test("+ Sample: scelgo dalla libreria, suona sugli step, ha il suo canale nel Mixer, poi lo tolgo", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  let scaricato = 0;
  await page.route("**/rest/v1/samples*", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "s1", nome: "Vox chop", durata: 1.5, path: PATH }]) }),
  );
  await page.route("**/storage/v1/object/sign/samples/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: `/object/sign/samples/${PATH}?token=t` }) }),
  );
  await page.route(`**/storage/v1/object/sign/samples/${PATH}?token=t`, (r) => {
    scaricato++;
    return r.fulfill({ status: 200, contentType: "audio/wav", body: melodia([72, 76, 79], 0.5) });
  });

  await page.getByRole("button", { name: "+ Sample" }).click();
  const pannello = page.getByRole("dialog", { name: "Sample 1" });
  await pannello.getByRole("button", { name: /Vox chop/ }).click();
  await expect(page.getByRole("dialog", { name: "Sample 1 · Vox chop" })).toBeVisible();
  await expect.poll(() => scaricato).toBeGreaterThan(0);
  // la forma d'onda: trascino il bordo destro a metà e la fine del taglio diventa ~0,75 s
  const onda = page.locator("canvas.ds-onda-sample");
  await expect(onda).toBeVisible();
  const box = (await onda.boundingBox())!;
  await page.mouse.move(box.x + box.width - 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.getByRole("dialog")).toContainText(/Suona da 0,00 s a 0,7\d s/);
  // il tono
  await page.getByLabel(/Tono/).fill("5");
  await expect(page.getByRole("dialog")).toContainText("tono +5");
  // adatta al tempo: 2 battiti a 122 BPM, con lo stretch (stesso tono)
  await page.getByRole("dialog").getByRole("button", { name: "2 battiti" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Stretch" }).click();
  await expect(page.getByRole("dialog")).toContainText("Dura 0,98 s · 2 battiti a 122 BPM");
  await page.keyboard.press("Escape");

  const riga = page.locator('[data-panel="beat"] [data-row="smp1"]');
  await expect(riga.locator(".hw-seq-name")).toHaveText("Vox chop");
  await riga.getByRole("button", { name: "Vox chop step 1", exact: true }).click();
  await riga.getByRole("button", { name: "Vox chop step 9", exact: true }).click();
  await expect(riga.locator('.hw-key[aria-pressed="true"]')).toHaveCount(2);
  await page.keyboard.press("Space"); // Play: nessun errore con il sample che suona
  await page.waitForTimeout(800);
  await page.keyboard.press("Space");

  // lo stem del canale Sample c'è, con il nome del sample, e non è muto
  const stem = await scarica(page, "Stem");
  const z = stem.dati;
  const trovati: Record<string, number> = {};
  for (let i = 0; z.readUInt32LE(i) === 0x04034b50; ) {
    const size = z.readUInt32LE(i + 18);
    const len = z.readUInt16LE(i + 26);
    trovati[z.toString("utf8", i + 30, i + 30 + len)] = wav(z.subarray(i + 30 + len, i + 30 + len + size)).peak;
    i += 30 + len + size;
  }
  const vox = Object.keys(trovati).find((n) => n.endsWith("Vox chop.wav"));
  expect(vox, Object.keys(trovati).join(", ")).toBeTruthy();
  expect(trovati[vox!]).toBeGreaterThan(0.05);

  await vista(page, "Mixer");
  await expect(page.locator(".hw-strip").filter({ hasText: "Vox chop" }).first()).toBeVisible();
  await vista(page, "Beat");
  await riga.locator(".hw-seq-name").click();
  await page.getByRole("button", { name: "Togli dal progetto" }).click();
  await expect(riga).toHaveCount(0);
  expect(err).toEqual([]);
});

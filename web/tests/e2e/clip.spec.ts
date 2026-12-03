// Le clip audio della Song: + Audio, scelgo una registrazione della libreria, compare la striscia sotto le battute, la
// sposto e cambio traccia; la traccia ha il suo canale nel Mixer e il suo stem (libreria e spazio file finti).
import { expect, test } from "@playwright/test";
import { apri, errori, melodia, scarica, vista, wav } from "./aiuto";

const PATH = "00000000-0000-0000-0000-0000000000aa/22222222-2222-2222-2222-222222222222.wav";

test("+ Audio nella Song: la clip suona, si sposta, ha il suo canale e il suo stem", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.route("**/rest/v1/samples*", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "s2", nome: "Strofa", durata: 3, path: PATH }]) }),
  );
  await page.route("**/storage/v1/object/sign/samples/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: `/object/sign/samples/${PATH}?token=t` }) }),
  );
  await page.route(`**/storage/v1/object/sign/samples/${PATH}?token=t`, (r) =>
    r.fulfill({ status: 200, contentType: "audio/wav", body: melodia([60, 64, 67, 72, 67, 64], 0.5) }),
  );

  await vista(page, "Song");
  const song = page.locator('[data-panel="song"]');
  await song.getByRole("button", { name: "Song", exact: true }).click();
  await song.getByRole("button", { name: "+ Audio" }).click();
  await page.getByRole("dialog", { name: "Nuova clip audio" }).getByRole("button", { name: /Strofa/ }).click();
  const pannello = page.getByRole("dialog", { name: "Clip audio · Strofa" });
  await expect(pannello).toBeVisible();
  // 3 s a 122 BPM (una battuta = 1,97 s): due battute, dalla 1 alla 2
  await expect(pannello).toContainText("Battute 1–2");
  await expect(page.locator("canvas.ds-onda-sample")).toBeVisible();
  await pannello.getByRole("button", { name: "Una battuta dopo" }).click();
  await pannello.getByRole("button", { name: "Una battuta dopo" }).click();
  await expect(pannello).toContainText("Battute 3–4");
  await pannello.getByRole("button", { name: "Audio 2" }).click();
  await pannello.getByRole("button", { name: "▶ Prova" }).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");

  // la striscia sotto le battute 3 e 4, con il nome sulla prima
  const strisce = song.locator('.hw-clip[data-track="aud2"]');
  await expect(strisce).toHaveCount(2);
  await expect(strisce.first()).toHaveText("Strofa");
  // la forma d'onda dentro le strisce: la prima battuta ha l'onda disegnata (pixel non vuoti)
  await expect(strisce.locator("canvas.hw-clip-onda")).toHaveCount(2);
  await expect
    .poll(() =>
      strisce.first().locator("canvas").evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
        return n;
      }),
    )
    .toBeGreaterThan(50);
  await page.keyboard.press("Space"); // Play della canzone con la clip: nessun errore
  await page.waitForTimeout(800);
  await page.keyboard.press("Space");

  // lo stem della traccia Audio 2 c'è e non è muto
  const stem = await scarica(page, "Stem");
  const z = stem.dati;
  const trovati: Record<string, number> = {};
  for (let i = 0; z.readUInt32LE(i) === 0x04034b50; ) {
    const size = z.readUInt32LE(i + 18);
    const len = z.readUInt16LE(i + 26);
    trovati[z.toString("utf8", i + 30, i + 30 + len)] = wav(z.subarray(i + 30 + len, i + 30 + len + size)).peak;
    i += 30 + len + size;
  }
  const audio = Object.keys(trovati).find((n) => n.endsWith("Audio 2.wav"));
  expect(audio, Object.keys(trovati).join(", ")).toBeTruthy();
  expect(trovati[audio!]).toBeGreaterThan(0.05);

  await vista(page, "Mixer");
  await expect(page.locator(".hw-strip").filter({ hasText: "Audio 2" }).first()).toBeVisible();
  await expect(page.locator(".hw-strip").filter({ hasText: "Audio 1" })).toHaveCount(0);

  // tolgo la clip: la striscia sparisce
  await vista(page, "Song");
  await strisce.first().click();
  await page.getByRole("button", { name: "Togli la clip" }).click();
  await expect(song.locator(".hw-clip")).toHaveCount(0);
  expect(err).toEqual([]);
});

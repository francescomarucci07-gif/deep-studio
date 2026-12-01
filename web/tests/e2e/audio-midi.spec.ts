// Audio → MIDI: un file con una melodia nota (Do5 Mi5 Sol5 Do6) diventa note del Lead, con Basic Pitch vero nel browser.
import { expect, test } from "@playwright/test";
import { apri, errori, noteRoll, vista } from "./aiuto";

// un WAV mono 16 bit con note pure (un po' di armoniche, attacco e rilascio morbidi), mezzo secondo ciascuna
function melodia(midi: number[], noteSec = 0.5, rate = 22050) {
  const n = Math.round(midi.length * noteSec * rate);
  const data = Buffer.alloc(44 + n * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const k = Math.floor(t / noteSec);
    const local = t - k * noteSec;
    const f = 440 * 2 ** ((midi[k] - 69) / 12);
    const env = Math.min(1, local / 0.01) * Math.min(1, (noteSec - local) / 0.05);
    const v = 0.5 * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2);
  }
  return data;
}

test("Da audio: un file con Do5 Mi5 Sol5 Do6 diventa note del Lead, in un passo di Annulla", async ({ page }) => {
  test.setTimeout(120_000);
  const err = errori(page);
  await apri(page, "empty");
  await vista(page, "Roll");
  await page.getByRole("group", { name: "Strumento nel piano roll" }).getByRole("button", { name: "Lead", exact: true }).click();
  await page.getByRole("button", { name: "Da audio a note" }).click();
  const dialog = page.getByRole("dialog", { name: /Da audio a note/ });
  await dialog.locator('input[type="file"]').setInputFiles({ name: "melodia.wav", mimeType: "audio/wav", buffer: melodia([72, 76, 79, 84]) });
  await expect(dialog).toContainText("Ho sentito", { timeout: 90_000 });
  await expect(dialog.locator(".ds-audiomidi-notes")).toContainText("Do5");
  await dialog.getByRole("button", { name: "Metti nel pattern A" }).click();
  await expect(dialog).toHaveCount(0);
  // a 120 BPM mezzo secondo = 4 step: le note cadono su 1, 5, 9, 13
  const note = await noteRoll(page);
  for (const n of ["Do5@1", "Mi5@5", "Sol5@9", "Do6@13"]) expect(note.some((x) => x.startsWith(n)), `${n} in ${note.join(" ")}`).toBe(true);
  await page.keyboard.press("Control+z");
  await expect.poll(async () => (await noteRoll(page)).length).toBe(0);
  expect(err).toEqual([]);
});

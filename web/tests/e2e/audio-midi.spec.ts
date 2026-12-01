// Audio → MIDI: un file con una melodia nota (Do5 Mi5 Sol5 Do6) diventa note del Lead, con Basic Pitch vero nel browser.
import { expect, test } from "@playwright/test";
import { apri, errori, melodia, noteRoll, vista } from "./aiuto";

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

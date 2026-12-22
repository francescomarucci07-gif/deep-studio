// Il dito sul telefono nel Mixer (eventi touch veri di Chromium). I fader col dito sono relativi, come nelle app DAW:
// si muovono solo se li prendi dal cappuccio; il dito che parte dal binario (per scorrere la pagina) non cambia il volume.
import { expect, test } from "@playwright/test";
import { apri, dito, errori } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("Mixer col dito: il binario non fa saltare il volume, il cappuccio si trascina; le manopole girano", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { trascina, tocca } = await dito(page);
  const mix = page.locator('[data-panel="mixer"]');
  const fader = mix.getByRole("slider", { name: "Volume Kick" });
  await fader.scrollIntoViewIfNeeded();
  const v0 = Number(await fader.inputValue()); // 0.9: il cappuccio è in alto
  let b = (await fader.boundingBox())!;
  const x = b.x + b.width / 2;
  // dal fondo del binario, lontano dal cappuccio: né un tocco né una strisciata cambiano il volume
  await tocca(x, b.y + b.height - 8);
  await trascina(x, b.y + b.height - 8, x, b.y + b.height - 108);
  await page.waitForTimeout(150);
  expect(Number(await fader.inputValue())).toBe(v0);
  // dal cappuccio: giù di circa un terzo della corsa
  await fader.scrollIntoViewIfNeeded();
  b = (await fader.boundingBox())!;
  const capY = b.y + (1 - v0) * (b.height - 14) + 7;
  await trascina(x, capY, x, capY + (b.height - 14) / 3);
  await expect.poll(async () => Number(await fader.inputValue())).toBeLessThan(v0 - 0.25);
  expect(Number(await fader.inputValue())).toBeGreaterThan(v0 - 0.45);
  // una manopola si gira trascinando su
  const rev = mix.getByRole("slider", { name: "Rev" }).first();
  await rev.scrollIntoViewIfNeeded();
  const r0 = Number(await rev.getAttribute("aria-valuenow"));
  const k = (await rev.boundingBox())!;
  await trascina(k.x + k.width / 2, k.y + k.height / 2, k.x + k.width / 2, k.y + k.height / 2 - 60);
  await expect.poll(async () => Number(await rev.getAttribute("aria-valuenow"))).toBeGreaterThan(r0);
  expect(err).toEqual([]);
});

// Il dito sul telefono nel Roll e nel Beat (eventi touch veri di Chromium). Sul telefono il Roll sta in mezzo alla pagina:
// passarci sopra in verticale per scorrere non deve né creare né togliere note.
import { expect, test } from "@playwright/test";
import { apri, cella, centro, dito, errori, noteRoll } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("Roll col dito: di lato disegna e allunga, un tocco mette o toglie, in verticale scorre senza toccare le note", async ({ page }) => {
  const err = errori(page);
  await apri(page, "empty");
  const { trascina, tocca } = await dito(page);
  await page.locator('[data-panel="roll"]').scrollIntoViewIfNeeded();
  await page.getByRole("group", { name: "Strumento nel piano roll" }).getByRole("button", { name: "Lead", exact: true }).click();
  const box = async (n: string, s: number) => {
    await cella(page, n, s).scrollIntoViewIfNeeded();
    return (await cella(page, n, s).boundingBox())!;
  };
  // di lato: Do5 dallo step 1 al 4
  const a = await box("Do5", 0);
  const z = await box("Do5", 3);
  await trascina(...centro(a), z.x + z.width / 2, a.y + a.height / 2);
  await expect.poll(() => noteRoll(page)).toEqual(["Do5@1(4)"]);
  // in verticale su una cella vuota: la pagina scorre, nessuna nota nuova
  const m = await box("Mi5", 6);
  const y0 = await page.evaluate(() => scrollY);
  await trascina(...centro(m), m.x + m.width / 2, m.y + m.height / 2 - 200);
  await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(y0);
  expect(await noteRoll(page)).toEqual(["Do5@1(4)"]);
  // in verticale partendo dalla nota: resta dov'è
  const d = await box("Do5", 0);
  await trascina(...centro(d), d.x + d.width / 2, d.y + d.height / 2 - 200);
  await page.waitForTimeout(150);
  expect(await noteRoll(page)).toEqual(["Do5@1(4)"]);
  // un tocco su una cella vuota mette la nota (con la lunghezza del pennello), un tocco sulla nota la toglie
  await tocca(...centro(await box("Sol5", 8)));
  await expect.poll(() => noteRoll(page)).toContain("Sol5@9(4)");
  await tocca(...centro(await box("Do5", 0)));
  await expect.poll(() => noteRoll(page)).toEqual(["Sol5@9(4)"]);
  expect(err).toEqual([]);
});

test("Beat col dito: con Vel acceso il dito su e giù cambia la forza del colpo", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { trascina } = await dito(page);
  const beat = page.locator('[data-panel="beat"]');
  await beat.scrollIntoViewIfNeeded();
  await beat.getByRole("button", { name: "Vel", exact: true }).click();
  const kick = beat.locator('[data-row="kick"] .hw-key[data-velkey]').first();
  const k = (await kick.boundingBox())!;
  await trascina(k.x + k.width / 2, k.y + k.height / 2, k.x + k.width / 2, k.y + 2);
  await expect(kick).toHaveAttribute("title", /Velocity (9\d|100)%/);
  expect(err).toEqual([]);
});

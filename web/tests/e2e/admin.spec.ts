// Le pagine degli admin (Segnalazioni, Consumi) con dati finti: niente fuori dallo schermo, singolari giusti, numeri in griglia.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

const fuori = (W: number) =>
  Array.from(document.querySelectorAll("main *"))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > W + 1 || r.left < -1);
    })
    .map((el) => (el.textContent ?? "").trim().slice(0, 30));

for (const [w, h] of [[390, 844], [1366, 800]] as const) {
  test(`segnalazioni a ${w} px`, async ({ page }) => {
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "segnalazioni");
    await expect(page.getByText("3 da guardare, 1 risolta.")).toBeVisible();
    // senza vista (segnalazione fuori dallo studio) niente "vista ?"
    await expect(page.locator("main")).not.toContainText("vista ?");
    expect(await page.evaluate(fuori, w)).toEqual([]);
    expect(err).toEqual([]);
  });

  test(`consumi a ${w} px`, async ({ page }) => {
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "consumi");
    const box = page.locator(".ds-stats > div");
    await expect(box).toHaveCount(6);
    // tutte le righe piene: 3 per riga sul computer, 2 sul telefono
    const tops = new Set(await box.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top))));
    expect(tops.size).toBe(w >= 600 ? 2 : 3);
    expect(await page.evaluate(fuori, w)).toEqual([]);
    expect(err).toEqual([]);
  });
}

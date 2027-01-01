// Meno movimento (prefers-reduced-motion del sistema): niente LED che lampeggiano, transizioni subito finite, e gli
// scorrimenti fatti dal codice (barra del telefono, lezioni, coach, tour) saltano invece di scivolare.
import { expect, test, type Page } from "@playwright/test";
import { apri, errori } from "./aiuto";

// ricorda come è stato chiesto l'ultimo scorrimento
const spia = (page: Page) =>
  page.addInitScript(() => {
    const orig = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
      (window as unknown as { ultimoScorrimento?: string }).ultimoScorrimento = typeof arg === "object" ? (arg.behavior ?? "auto") : "auto";
      return orig.call(this, arg);
    };
  });
const ultimo = (page: Page) => page.evaluate(() => (window as unknown as { ultimoScorrimento?: string }).ultimoScorrimento);

for (const meno of [true, false]) {
  test(`${meno ? "con" : "senza"} meno movimento: LED, transizioni e scorrimenti`, async ({ page }) => {
    const err = errori(page);
    await page.emulateMedia({ reducedMotion: meno ? "reduce" : "no-preference" });
    await page.setViewportSize({ width: 390, height: 844 });
    await spia(page);
    await apri(page, "starter");
    // la barra in cima del telefono: un tocco su Mixer scorre fin lì
    await page.locator(".hw-salti").getByRole("button", { name: "Mixer" }).click();
    await expect.poll(() => ultimo(page)).toBe(meno ? "auto" : "smooth");
    // il LED di REC lampeggia solo se il movimento va bene (sul computer, dove REC è nella barra in alto)
    await page.setViewportSize({ width: 1366, height: 800 });
    const rec = page.locator(".hw-transport .hw-btn--rec");
    await rec.click();
    const led = rec.locator(".hw-btn-led");
    const anim = await led.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { nome: cs.animationName, giri: cs.animationIterationCount };
    });
    if (meno) expect(anim.nome === "none" || anim.giri === "1").toBe(true); // acceso fisso
    else expect(anim).toEqual({ nome: "ds-blink", giri: "infinite" });
    await rec.click();
    const trans = await page.locator(".hw-btn").first().evaluate((el) => getComputedStyle(el).transitionDuration);
    if (meno) expect(trans.split(",").every((d) => parseFloat(d) < 0.001)).toBe(true);
    expect(err).toEqual([]);
  });
}

// La pagina Il tuo studio (con dati finti: /prova-studio?p=studio) sul telefono e sul computer: niente esce dallo
// schermo, Apri viene prima delle altre azioni, e sul computer i pulsanti restano a destra anche sotto un nome lungo.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

for (const [w, h] of [[390, 844], [1366, 800]] as const) {
  test(`Il tuo studio a ${w} px`, async ({ page }) => {
    const err = errori(page);
    await page.setViewportSize({ width: w, height: h });
    await apri(page, "studio");
    await expect(page.getByRole("heading", { name: "Il tuo studio" })).toBeVisible();
    const fuori = await page.evaluate((W) =>
      Array.from(document.querySelectorAll("main *"))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.right > W + 1 || r.left < -1);
        })
        .map((el) => (el.textContent ?? "").trim().slice(0, 30)),
    w);
    expect(fuori).toEqual([]);
    const riga = page.locator(".ds-studio-list > li", { hasText: "Groove della domenica" });
    const azioni = await riga.locator("a, button").allTextContents();
    expect(azioni[0]).toBe("Apri");
    await expect(riga.getByText("Rinomina")).toBeVisible();
    await expect(page.getByText("118,5 BPM")).toBeVisible();
    if (w >= 1000) {
      // i pulsanti di un nome lungo e di uno corto finiscono allo stesso bordo destro
      const lungo = (await riga.getByRole("button", { name: "Elimina" }).boundingBox())!;
      const corto = (await page.locator(".ds-studio-list > li", { hasText: "Deep" }).first().getByRole("button", { name: "Elimina" }).boundingBox())!;
      expect(Math.abs(lungo.x + lungo.width - (corto.x + corto.width))).toBeLessThan(2);
    }
    expect(err).toEqual([]);
  });
}

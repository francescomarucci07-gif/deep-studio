// Il coach sul telefono: lo studio è una colonna lunga e la chat sta in fondo. Il pulsante Coach ↓ ci porta e ↑ Torna
// riporta dove eri; "Chiedi al coach" della lezione scende da solo alla chat, con la scheda ridotta che non copre la risposta.
import { expect, test } from "@playwright/test";
import { apri, centro, dito, errori } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("Coach ↓ porta alla chat, ↑ Torna riporta indietro; Chiedi al coach della lezione scende alla risposta", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { tocca } = await dito(page);
  const vai = page.locator(".hw-coach-vai");
  // un elemento è tutto nello schermo e niente gli sta sopra (scheda della lezione, pulsante)
  const libero = (sel: string) =>
    page.evaluate((sel) => {
      const el = document.querySelector(sel)!;
      const r = el.getBoundingClientRect();
      const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return r.top >= 0 && r.bottom <= innerHeight && !!e && el.contains(e);
    }, sel);
  await page.evaluate(() => scrollTo(0, 1500));
  await expect(vai).toHaveText("Coach ↓");
  await tocca(...centro((await vai.boundingBox())!));
  await expect(vai).toHaveText("↑ Torna");
  await expect.poll(() => libero(".console-coach textarea")).toBe(true);
  await page.waitForTimeout(600); // lo scorrimento morbido si ferma
  // si scrive e si manda col dito, la risposta arriva
  await tocca(...centro((await page.locator(".console-coach textarea").boundingBox())!));
  await page.keyboard.type("Come faccio un build?");
  await page.waitForTimeout(250);
  await tocca(...centro((await page.locator(".console-coach").getByRole("button", { name: /Invia/ }).boundingBox())!));
  await expect(page.locator(".console-coach .ds-chat")).toContainText("Ok, ti spiego.");
  await tocca(...centro((await vai.boundingBox())!));
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(1500);
  await expect(vai).toHaveText("Coach ↓");

  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "La bassline" }).click();
  const scheda = page.locator(".ds-lesson");
  // il pulsante sta sopra la scheda della lezione, non sotto
  await expect.poll(async () => (await vai.boundingBox())!.y + 48 <= (await scheda.boundingBox())!.y).toBe(true);
  await scheda.getByRole("button", { name: "Chiedi al coach" }).click();
  await expect(scheda).toHaveAttribute("data-small", "true");
  await expect(page.locator(".console-coach .ds-chat")).toContainText('Sono alla lezione "La bassline"');
  await expect(page.locator(".console-coach .ds-chat .ds-chat-msg").last()).toContainText("Ok, ti spiego.");
  await expect.poll(() => libero(".console-coach .ds-chat .ds-chat-msg:last-child")).toBe(true);
  await expect.poll(() => libero(".console-coach textarea")).toBe(true);
  expect(err).toEqual([]);
});

test("sul computer il pulsante Coach non c'è", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await apri(page);
  await expect(page.locator(".hw-coach-vai")).toBeHidden();
});

// Lo studio senza mouse: i pannelli prendono il focus, Tab resta dentro, Esc chiude e il focus torna al pulsante;
// la velocity si regola con le frecce; ogni fermata di Tab ha il segno del focus.
import { expect, test, type Page } from "@playwright/test";
import { apri, errori } from "./aiuto";

const attivo = (page: Page) => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim() ?? "");

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
});

test("i pannelli si aprono, si chiudono con Esc e il focus torna al pulsante", async ({ page }) => {
  const err = errori(page);
  await apri(page, "starter");
  const casi: [string, string][] = [
    ["button[aria-label='Tasti rapidi']", ".ds-tasti"],
    [".hw-views button:has-text('Segnala')", ".ds-report"],
    ["button:has-text('Impara')", ".ds-learn"],
    ["button:has-text('+ Sample')", ".ds-report"],
  ];
  for (const [sel, pannello] of casi) {
    const b = page.locator(sel).first();
    await b.focus();
    await page.keyboard.press("Enter");
    const dlg = page.locator(`${pannello}[role="dialog"]`);
    await expect(dlg).toBeVisible();
    // il focus è entrato nel pannello, e Tab ci resta
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    for (let i = 0; i < 25; i++) await page.keyboard.press("Tab");
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Shift+Tab");
    expect(await dlg.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    await page.keyboard.press("Escape");
    await expect(dlg).toHaveCount(0);
    await expect.poll(() => b.evaluate((el) => el === document.activeElement)).toBe(true);
  }
  // Versioni non è una finestra: Esc lo chiude se il focus è lì
  const v = page.locator("button[aria-label='Versioni']");
  await v.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".hw-versions")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".hw-versions")).toHaveCount(0);
  expect(await attivo(page)).toBe("Versioni");
  expect(err).toEqual([]);
});

test("la velocity del Roll si cambia con le frecce", async ({ page }) => {
  await apri(page, "starter");
  await page.locator(".hw-view", { hasText: "Roll" }).click();
  const bar = page.locator(".daw-vel-cell[role='slider']").first();
  await expect(bar).toBeVisible();
  const prima = Number(await bar.getAttribute("aria-valuenow"));
  await bar.focus();
  await page.keyboard.press("ArrowDown");
  await expect(bar).toHaveAttribute("aria-valuenow", String(prima - 5));
  await page.keyboard.press("Shift+ArrowUp");
  await expect(bar).toHaveAttribute("aria-valuenow", String(prima - 4));
  // le frecce restano alla barra: il pattern e la vista non cambiano
  await expect(page.locator(".hw-view", { hasText: "Roll" })).toHaveAttribute("aria-pressed", "true");
});

test("ogni fermata di Tab nello studio ha il segno del focus", async ({ page }) => {
  await apri(page, "starter");
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  const senza = new Set<string>();
  for (let i = 0; i < 120; i++) {
    await page.keyboard.press("Tab");
    const r = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const segno = (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none";
      return segno ? null : `${el.tagName}.${el.className} ${el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 20)}`;
    });
    if (r) senza.add(r);
  }
  expect([...senza]).toEqual([]);
});

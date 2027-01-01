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

test("Filtro… della Song da tastiera: le frecce scelgono, Invio applica, Esc lascia stare", async ({ page }) => {
  await apri(page, "starter");
  await page.locator(".hw-view", { hasText: "Song" }).click();
  const bar = (b: number) => page.locator(`.hw-bar-cell[data-bar="${b}"] .hw-bar`);
  await bar(0).click({ modifiers: ["Control"] });
  await bar(3).click({ modifiers: ["Shift"] });
  const menu = page.getByLabel("Forma del filtro del master sulle battute selezionate");
  const undo = page.getByRole("button", { name: "Annulla" });
  await expect(undo).toBeDisabled();
  await menu.focus();
  // due frecce: arrivo alla seconda forma senza applicare la prima
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menu).toHaveValue("discesa");
  await expect(undo).toBeDisabled();
  // Esc: si torna a "Filtro…", niente di fatto, e la selezione resta
  await page.keyboard.press("Escape");
  await expect(menu).toHaveValue("");
  await expect(undo).toBeDisabled();
  await expect(page.locator(".hw-bar-cell[data-sel=\"true\"]")).toHaveCount(4);
  // Invio applica la forma scelta
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(undo).toBeEnabled();
  await expect(menu).toHaveValue("");
  // col mouse (o con il menu del browser) la scelta si applica subito, come prima
  await page.keyboard.press("Control+z");
  await expect(undo).toBeDisabled();
  await menu.selectOption("onda");
  await expect(undo).toBeEnabled();
});

test("il menu Export da tastiera: ↓ entra, le frecce scorrono, Esc torna al pulsante", async ({ page }) => {
  await apri(page, "starter");
  const btn = page.getByRole("button", { name: "Export" });
  await btn.focus();
  await page.keyboard.press("Enter");
  const voci = page.getByRole("menuitem");
  await expect(voci.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(voci.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp"); // dalla prima si gira all'ultima
  await expect(voci.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(voci.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(voci).toHaveCount(0);
  await expect(btn).toBeFocused();
  // ↓ sul pulsante chiuso lo apre
  await page.keyboard.press("ArrowDown");
  await expect(voci.first()).toBeFocused();
  // col mouse il focus resta dov'era
  await page.keyboard.press("Escape");
  await btn.click();
  await expect(voci.first()).toBeVisible();
  await expect(btn).toBeFocused();
});

test("lo slot degli insert da tastiera: le frecce non sostituiscono il plugin finché non premi Invio", async ({ page }) => {
  await apri(page, "starter");
  await page.locator(".hw-view", { hasText: "Mixer" }).click();
  await page.getByRole("button", { name: "Plugin di Bass" }).click();
  const slot = page.locator("#slot-0");
  await slot.selectOption("compressor"); // col mouse si mette subito, come prima
  await expect(slot).toHaveValue("compressor");
  // scorro con le frecce: il compressore resta dov'è
  await slot.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const scelto = await slot.inputValue();
  expect(scelto).not.toBe("compressor");
  await page.keyboard.press("Escape");
  await expect(slot).toHaveValue("compressor");
  await expect(page.locator(".hw-rack")).toContainText("Compressore");
  // Invio mette il plugin scelto
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(slot).not.toHaveValue("compressor");
  await expect(slot).not.toHaveValue("");
});

test("Beat e Roll da tastiera: la griglia è una fermata sola, le frecce si muovono, Invio mette la nota", async ({ page }) => {
  const err = errori(page);
  await apri(page, "starter");
  // Beat: una sola casella raggiungibile con Tab (la prima accesa: il kick sul primo step)
  const beat = page.locator(".hw-seq-grid");
  await expect(beat.locator('[data-cella][tabindex="0"]')).toHaveCount(1);
  await beat.locator('[data-cella][tabindex="0"]').focus();
  expect(await attivo(page)).toBe("Kick step 1");
  await page.keyboard.press("ArrowRight");
  expect(await attivo(page)).toBe("Kick step 2");
  await page.keyboard.press("ArrowDown");
  expect(await attivo(page)).toBe("Clap step 2");
  const clap2 = page.getByRole("button", { name: "Clap step 2", exact: true });
  await expect(clap2).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Enter");
  await expect(clap2).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Shift+ArrowRight"); // un battito
  expect(await attivo(page)).toBe("Clap step 6");
  await page.keyboard.press("End");
  expect(await attivo(page)).toBe("Clap step 16");
  await expect(page.locator(".console-stage")).toHaveAttribute("data-view", "beat"); // le frecce non cambiano vista né suonano pad
  // un Tab e sei fuori dalla griglia; Maiusc+Tab ti riporta dove eri
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest(".hw-seq-grid [data-cella]"))).toBe(false);
  await page.keyboard.press("Shift+Tab");
  expect(await attivo(page)).toBe("Clap step 16");

  // Roll: stesso giro sulle note del basso
  await page.locator(".hw-view", { hasText: "Roll" }).click();
  const roll = page.locator(".daw-roll");
  await expect(roll.locator('[data-cella][tabindex="0"]')).toHaveCount(1);
  await expect(roll.locator(".daw-key").first()).toHaveAttribute("tabindex", "-1");
  await roll.locator('[data-cella][tabindex="0"]').focus();
  const prima = await attivo(page);
  await page.keyboard.press("ArrowUp");
  const sopra = await attivo(page);
  expect(sopra).not.toBe(prima);
  expect(sopra.replace(/^\S+ /, "")).toBe(prima.replace(/^\S+ /, "").replace(/, lunga.*/, "")); // stesso step, nota più alta
  await page.keyboard.press("ArrowRight");
  const cella = page.locator(":focus");
  const acceso = await cella.getAttribute("aria-pressed");
  await page.keyboard.press("Enter");
  await expect(cella).toHaveAttribute("aria-pressed", acceso === "true" ? "false" : "true");
  expect(err).toEqual([]);
});

test("Song e Auto da tastiera: frecce tra le battute, Invio dipinge o seleziona, ↑ ↓ sui cursori cambiano il valore", async ({ page }) => {
  const err = errori(page);
  await apri(page, "starter");
  await page.locator(".hw-view", { hasText: "Song" }).click();
  const song = page.locator(".hw-song-bars");
  await expect(song.locator('[data-cella][tabindex="0"]')).toHaveCount(1);
  await song.locator('[data-cella][tabindex="0"]').focus();
  expect(await attivo(page)).toMatch(/battuta 1/i); // il numero della battuta da cui parte la canzone
  await page.keyboard.press("ArrowDown");
  expect(await attivo(page)).toMatch(/^Battuta 1: /);
  await page.keyboard.press("Shift+ArrowRight"); // 4 battute
  expect(await attivo(page)).toMatch(/^Battuta 5: /);
  // Invio dipinge con il pennello (qui: svuota se c'è già quel pattern, se no lo mette)
  const b5 = page.locator('.hw-bar-cell[data-bar="4"] .hw-bar');
  const prima = await b5.getAttribute("data-slot");
  await page.keyboard.press("Enter");
  await expect(b5).not.toHaveAttribute("data-slot", prima!);
  // Maiusc+Invio seleziona, le frecce vanno avanti, Maiusc+Invio allunga: 4 battute selezionate
  await page.keyboard.press("Shift+Enter");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator('.hw-bar-cell[data-sel="true"]')).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(page.locator('.hw-bar-cell[data-sel="true"]')).toHaveCount(0);

  // Auto: i cursori sono una fermata, ← → cambiano colonna, ↑ mette un punto
  await page.locator(".hw-view", { hasText: "Auto" }).click();
  const auto = page.locator(".hw-auto-grid");
  await expect(auto.locator('[data-fader][tabindex="0"]')).toHaveCount(1);
  await expect(auto.locator('[data-num][tabindex="0"]')).toHaveCount(1);
  await auto.locator('[data-fader][tabindex="0"]').focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  const col = page.locator(".hw-auto-bar", { has: page.locator(":focus") });
  await expect(col).toHaveAttribute("data-b", "8"); // la terza battuta (4 battiti a battuta)
  await expect(col).toHaveAttribute("data-point", "false");
  await page.keyboard.press("ArrowUp");
  await expect(col).toHaveAttribute("data-point", "true");
  // i numeri: Invio seleziona, Maiusc+Invio allunga
  await auto.locator('[data-num][tabindex="0"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+Enter");
  await expect(page.locator('.hw-auto-bar[data-sel="true"]')).toHaveCount(2);
  expect(err).toEqual([]);
});

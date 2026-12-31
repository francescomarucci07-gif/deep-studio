// Quello che legge un lettore di schermo (VoiceOver, NVDA): l'albero di accessibilità di Chrome. Ogni controllo di ogni
// vista ha un nome, e nessun nome è fatto solo di numeri o simboli ("+4", "1234" a voce non dicono niente).
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

const RUOLI = new Set(["button", "checkbox", "slider", "combobox", "textbox", "link", "menuitem", "tab", "switch", "spinbutton", "radio", "listbox", "searchbox"]);
type Nodo = { ignored: boolean; role?: { value: string }; name?: { value: string }; properties?: { name: string; value: { value: unknown } }[] };

test("ogni controllo dello studio ha un nome che si capisce a voce", async ({ page }) => {
  test.setTimeout(120000);
  const err = errori(page);
  await page.setViewportSize({ width: 1366, height: 800 });
  await apri(page, "starter");
  const cdp = await page.context().newCDPSession(page);
  for (const vista of ["Beat", "Roll", "Song", "Mixer", "Auto"]) {
    await page.locator(".hw-view", { hasText: vista }).click();
    if (vista === "Mixer") await page.getByRole("button", { name: "Plugin di Bass" }).click();
    await page.waitForTimeout(300);
    const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as { nodes: Nodo[] };
    const controlli = nodes.filter((n) => !n.ignored && RUOLI.has(n.role?.value ?? ""));
    expect(controlli.length, vista).toBeGreaterThan(50);
    const nomi = controlli.map((n) => `${n.role?.value} "${(n.name?.value ?? "").trim()}"`);
    expect(nomi.filter((n) => n.endsWith('""')), `${vista}: controlli senza nome`).toEqual([]);
    expect(nomi.filter((n) => /"[^a-zA-Zà-ùÀ-Ù]+"$/.test(n)), `${vista}: nomi solo di numeri o simboli`).toEqual([]);
  }
  expect(err).toEqual([]);
});

test("gli step del Beat e le caselle del Roll dicono se sono accesi", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 800 });
  await apri(page, "starter");
  const kick1 = page.getByRole("button", { name: "Kick step 1", exact: true });
  await expect(kick1).toHaveAttribute("aria-pressed", "true");
  await kick1.click();
  await expect(kick1).toHaveAttribute("aria-pressed", "false");
  await page.locator(".hw-view", { hasText: "Roll" }).click();
  const cella = page.getByRole("button", { name: /^[A-Z][a-z]#?\d step 3$/ }).first();
  await expect(cella).toHaveAttribute("aria-pressed", /true|false/);
});

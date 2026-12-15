// Il sidechain regolabile: ▾ accanto all'interruttore apre Quanto, Durata e i canali che pompano.
import { expect, test } from "@playwright/test";
import { apri, errori } from "./aiuto";

test("sidechain: quanto abbassa, quanto dura, su quali canali; Esc chiude, Ctrl+Z torna indietro", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await page.getByRole("button", { name: "Regola il sidechain" }).click();
  const pannello = page.getByRole("dialog", { name: "Sidechain" });
  await expect(pannello).toBeVisible();
  // di base: -80%, 2.5 step, Bass e Chords
  const quanto = pannello.getByRole("slider", { name: "Quanto" });
  await expect(quanto).toHaveAttribute("aria-valuetext", "-80%");
  await expect(pannello.getByRole("slider", { name: "Durata" })).toHaveAttribute("aria-valuetext", "2.5 step");
  const canale = (n: string) => pannello.getByRole("button", { name: n, exact: true });
  await expect(canale("Bass")).toHaveAttribute("aria-pressed", "true");
  await expect(canale("Lead")).toHaveAttribute("aria-pressed", "false");

  await quanto.focus();
  for (let k = 0; k < 3; k++) await page.keyboard.press("ArrowUp");
  await expect(quanto).toHaveAttribute("aria-valuetext", "-95%");
  await pannello.getByRole("slider", { name: "Durata" }).dblclick(); // doppio clic = di base: resta 2.5
  await canale("Lead").click();
  await expect(canale("Lead")).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Escape");
  await expect(pannello).toBeHidden();
  // le scelte restano nel progetto
  await page.getByRole("button", { name: "Regola il sidechain" }).click();
  await expect(quanto).toHaveAttribute("aria-valuetext", "-95%");
  await expect(canale("Lead")).toHaveAttribute("aria-pressed", "true");
  // un clic fuori chiude, Ctrl+Z toglie il Lead
  await page.locator(".hw-lcd-unit").click();
  await expect(pannello).toBeHidden();
  await page.keyboard.press("Control+z");
  await page.getByRole("button", { name: "Regola il sidechain" }).click();
  await expect(canale("Lead")).toHaveAttribute("aria-pressed", "false");
  expect(err).toEqual([]);
});

// Pagina Auto: la matita disegna la curva con un gesto, la gomma toglie i punti, Ctrl+Z annulla tutto il gesto.
import { expect, test } from "@playwright/test";
import { apri, errori, vista } from "./aiuto";

test("matita e gomma: un build del filtro in un gesto, battute saltate riempite, un Ctrl+Z", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  // il centro orizzontale di una battuta e l'altezza di un valore (0 = in basso, 1 = in alto) sul suo cursore
  const punto = async (b: number, u: number) => {
    const r = (await f(b).boundingBox())!;
    return { x: r.x + r.width / 2, y: r.y + r.height * (1 - u) };
  };
  await page.getByRole("button", { name: "✎ Matita" }).click();
  // dal basso della battuta 1 (filtro chiuso) al centro della battuta 8 (aperto), in due soli movimenti
  const a = await punto(0, 0.02);
  const b = await punto(3, 0.25);
  const c = await punto(7, 0.5);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y);
  await page.mouse.move(c.x, c.y);
  await page.mouse.up();
  const valori = async () => Promise.all([0, 1, 2, 3, 5, 7, 8].map(async (i) => Number(await f(i).inputValue())));
  const [v0, v1, v2, v3, v5, v7] = await valori();
  expect(v0).toBeLessThan(-0.9);
  expect(v3).toBeCloseTo(-0.5, 1);
  expect(v1).toBeGreaterThan(v0); // le battute in mezzo: in linea retta
  expect(v2).toBeGreaterThan(v1);
  expect(v5).toBeGreaterThan(v3);
  expect(v7).toBe(0); // il centro si aggancia a 0: il filtro si riapre davvero
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(8);
  await expect(page.locator("#auto-target option:checked")).toHaveText("● Master");

  // la gomma toglie i punti dove passa
  await page.getByRole("button", { name: "⌫ Gomma" }).click();
  const g1 = await punto(4, 0.5);
  const g2 = await punto(6, 0.5);
  await page.mouse.move(g1.x, g1.y);
  await page.mouse.down();
  await page.mouse.move(g2.x, g2.y);
  await page.mouse.up();
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(5);

  // un Ctrl+Z annulla tutta la gomma, un altro tutto il disegno
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(8);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(0);
  expect(err).toEqual([]);
});

test("copia e incolla: lo stesso build in un altro punto e su un'altra corsia, Duplica, Canc", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  const num = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b + 1}`, exact: true });
  // un build del filtro sulle battute 1–3
  for (const [b, v] of [[0, "-0.8"], [1, "-0.4"], [2, "0"]] as const) await f(b).fill(v);
  // trascino sui numeri 1 → 3 e copio
  const r0 = (await num(0).boundingBox())!;
  const r2 = (await num(2).boundingBox())!;
  await page.mouse.move(r0.x + r0.width / 2, r0.y + r0.height / 2);
  await page.mouse.down();
  await page.mouse.move(r2.x + r2.width / 2, r2.y + r2.height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".hw-auto-bar[data-sel='true']")).toHaveCount(3);
  await page.keyboard.press("Control+c");
  // clic sulla battuta 9 e Ctrl+V: la stessa forma
  await num(8).click();
  await page.keyboard.press("Control+v");
  expect(await Promise.all([8, 9, 10].map(async (i) => Number(await f(i).inputValue())))).toEqual([-0.8, -0.4, 0]);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(6);
  // Duplica (Ctrl+D) ripete subito dopo
  await page.keyboard.press("Control+d");
  expect(Number(await f(11).inputValue())).toBe(-0.8);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(9);
  // Canc toglie i punti selezionati (ora le battute 12–14), Ctrl+Z li rimette: un passo per comando
  await page.keyboard.press("Delete");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(6);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(9);
  // la stessa forma sul volume: dal basso all'alto della corsia (filtro -0.8 = 10% → volume 0.1)
  await page.getByRole("button", { name: "Volume", exact: true }).click();
  await num(0).click();
  await page.getByRole("button", { name: "Incolla" }).click();
  expect(await Promise.all([0, 1, 2].map(async (i) => Number(await f(i).inputValue())))).toEqual([0.1, 0.3, 0.5]);
  expect(err).toEqual([]);
});

test("griglia Battiti: un punto dentro la battuta, si vede anche con le Battute, copia tra le due griglie", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const bars = await page.locator(".hw-auto-fader").count();
  await page.getByRole("button", { name: "Battiti", exact: true }).click();
  await expect(page.locator(".hw-auto-fader")).toHaveCount(bars * 4);
  // un punto sul secondo battito della battuta 2
  await page.getByRole("slider", { name: /^Battuta 2, battito 2: filtro/ }).fill("-0.6");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(1);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveAttribute("data-b", "5");
  // con le Battute la battuta 2 ha un punto (sul suo secondo battito); il suo primo battito resta senza
  await page.getByRole("button", { name: "Battute", exact: true }).click();
  await expect(page.locator(".hw-auto-fader")).toHaveCount(bars);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(1);
  await expect(page.getByRole("slider", { name: /^Battuta 2: filtro senza punto/ })).toBeVisible();
  // copio la battuta 2 e la incollo sulla 5: il punto resta sul secondo battito
  await page.getByRole("button", { name: "Seleziona la battuta 2", exact: true }).click();
  await page.keyboard.press("Control+c");
  await page.getByRole("button", { name: "Seleziona la battuta 5", exact: true }).click();
  await page.keyboard.press("Control+v");
  await page.getByRole("button", { name: "Battiti", exact: true }).click();
  await expect(page.locator(".hw-auto-bar[data-point='true'][data-b='17']")).toHaveCount(1);
  expect(Number(await page.getByRole("slider", { name: /^Battuta 5, battito 2: filtro/ }).inputValue())).toBe(-0.6);
  // la scelta della griglia resta nel browser
  await page.reload();
  await vista(page, "Auto");
  await expect(page.getByRole("button", { name: "Battiti", exact: true })).toHaveAttribute("aria-pressed", "true");
  expect(err).toEqual([]);
});

test("curva tra i punti: il tratto selezionato parte lento e sale di colpo, Ctrl+Z lo rimette dritto", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  await f(0).fill("-0.8");
  await f(4).fill("0");
  const curva = page.getByRole("slider", { name: "Curva dei tratti selezionati" });
  await expect(curva).toBeDisabled(); // spenta senza selezione
  // a metà del tratto dritto il filtro è a metà strada
  expect(Number(await f(2).inputValue())).toBeCloseTo(-0.4, 1);
  await page.getByRole("button", { name: "Seleziona la battuta 1", exact: true }).click();
  await curva.fill("0.7");
  await expect(curva).toHaveAttribute("aria-valuetext", "lenta, poi sale di colpo");
  await expect.poll(async () => Number(await f(2).inputValue())).toBeLessThan(-0.6);
  // i punti non si muovono: cambia solo la strada tra l'uno e l'altro
  expect(Number(await f(0).inputValue())).toBe(-0.8);
  expect(Number(await f(4).inputValue())).toBe(0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect.poll(async () => Number(await f(2).inputValue())).toBeCloseTo(-0.4, 1);
  expect(err).toEqual([]);
});

test("forme pronte: un build sulle battute selezionate, una pompa sul volume, un Ctrl+Z", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  const num = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b + 1}`, exact: true });
  const forma = page.getByRole("combobox", { name: "Forma sulle battute selezionate" });
  await expect(forma).toBeDisabled(); // spenta senza selezione
  await num(4).click();
  await num(7).click({ modifiers: ["Shift"] });
  await forma.selectOption("build");
  // dalla battuta 5 (quasi chiuso) all'ultimo battito della 8 (spento), lento all'inizio
  expect(Number(await f(4).inputValue())).toBe(-0.84);
  expect(Number(await f(8).inputValue())).toBe(0);
  expect(Number(await f(5).inputValue())).toBeLessThan(-0.7);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(2); // battuta 5 e battuta 8 (il suo 4° battito)
  await expect(forma).toHaveValue(""); // il menu torna su Forma… per la prossima
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(0);
  // la pompa sul volume del master, con la griglia Battiti: giù sull'1 e sul 3, su sul 2 e sul 4
  const pannello = page.locator('[data-panel="auto"]');
  await pannello.locator(".hw-btn", { hasText: "Volume" }).click();
  await page.getByRole("button", { name: "Battiti", exact: true }).click();
  const beat = (q: number) => page.getByRole("button", { name: `Seleziona la battuta 1, battito ${q}`, exact: true });
  await beat(1).click();
  await beat(4).click({ modifiers: ["Shift"] });
  await forma.selectOption("pompa");
  const v = await Promise.all([0, 1, 2, 3].map(async (i) => Number(await f(i).inputValue())));
  expect(v).toEqual([0.3, 1, 0.3, 1]);
  expect(err).toEqual([]);
});

test("curva trascinando: ◠ Curva piega il tratto sotto il puntatore, Alt + trascina senza strumento, un Ctrl+Z per gesto", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  await vista(page, "Auto");
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  await f(0).fill("-0.8");
  await f(4).fill("0");
  const mezzo = async () => Number(await f(2).inputValue());
  expect(await mezzo()).toBeCloseTo(-0.4, 1);
  const r = (await f(2).boundingBox())!;
  const x = r.x + r.width / 2;
  const y = r.y + r.height / 2;
  const trascina = async (dy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + dy / 2);
    await page.mouse.move(x, y + dy);
    await page.mouse.up();
  };
  // lo strumento: in giù = la riga scende sotto la linea retta (lenta, poi sale di colpo)
  await page.getByRole("button", { name: "◠ Curva" }).click();
  await trascina(80);
  await expect.poll(mezzo).toBeLessThan(-0.6);
  expect(Number(await f(0).inputValue())).toBe(-0.8); // i punti restano dove sono
  await page.keyboard.press("Control+z");
  await expect.poll(mezzo).toBeCloseTo(-0.4, 1);
  // senza strumento, Alt + trascina in su: la riga sale sopra la linea retta e il cursore sotto non si muove
  await page.getByRole("button", { name: "◠ Curva" }).click();
  await page.keyboard.down("Alt");
  await trascina(-80);
  await page.keyboard.up("Alt");
  await expect.poll(mezzo).toBeGreaterThan(-0.2);
  await expect(page.locator(".hw-auto-bar[data-point='true']")).toHaveCount(2);
  expect(err).toEqual([]);
});

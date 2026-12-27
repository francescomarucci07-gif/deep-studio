// Le lezioni col dito (il 26 dic le 10 lezioni sono state provate tutte così; qui le tre con gesti che le altre prove col
// dito non coprono). La lezione 10 (Le automazioni) tutta col dito, al telefono, con eventi touch veri: nessuna scorciatoia da tastiera, niente
// Maiusc; a ogni passo che cambia vista la pagina porta quella vista in cima, sopra la scheda della lezione (prima la
// griglia di Auto restava sotto la scheda e il dito toccava la scheda).
import { expect, test, type Locator, type Page } from "@playwright/test";
import { apri, centro, dito, errori, melodia } from "./aiuto";

test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("lezione 10 col dito: Matita, Curva, Copia e Incolla, Battiti, Forma, coda di delay, Auto filter, Cutoff, Play", async ({ page }) => {
  test.setTimeout(90000);
  const err = errori(page);
  await apri(page);
  const { trascina, tocca } = await dito(page);
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  const scheda = page.locator(".ds-lesson");
  // un tocco al centro di un elemento (portato nello schermo solo se non c'è), e il dito non deve finire sulla scheda
  const tap = async (l: ReturnType<typeof page.locator>, fx = 0.5, fy = 0.5) => {
    // il tempo di spostare il dito sul pulsante: un tocco entro ~0,15 s dalla fine di un trascinamento il browser non lo
    // trasforma in clic (lo prende per la coda del gesto di prima)
    await page.waitForTimeout(250);
    await l.scrollIntoViewIfNeeded();
    const b = (await l.boundingBox())!;
    const x = b.x + b.width * fx;
    const y = b.y + b.height * fy;
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest(".ds-lesson"), [x, y]), "il dito tocca la scheda della lezione").toBe(false);
    await tocca(x, y);
    await page.waitForTimeout(150);
  };
  const f = (b: number) => page.locator(".hw-auto-fader").nth(b);
  const num = (b: number) => page.getByRole("button", { name: `Seleziona la battuta ${b + 1}`, exact: true });
  const pannello = page.locator('[data-panel="auto"]');
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Le automazioni" }).click();
  await expect(titolo).toHaveText(/1\/9/);
  // la griglia di Auto è salita sopra la scheda (scorrimento morbido: aspetto che si fermi)
  const fermo = async () => {
    let y = -1;
    await expect.poll(async () => { const prima = y; y = await page.evaluate(() => scrollY); return y === prima; }, { intervals: [150] }).toBe(true);
  };
  await fermo();
  await expect.poll(async () => (await f(0).boundingBox())!.y + (await f(0).boundingBox())!.height).toBeLessThan((await scheda.boundingBox())!.y);
  // 1. Matita: dal basso della battuta 5 al centro della 8
  await tap(pannello.getByRole("button", { name: /Matita/ }));
  const a = (await f(4).boundingBox())!;
  const b = (await f(7).boundingBox())!;
  await trascina(a.x + a.width / 2, a.y + a.height - 3, b.x + b.width / 2, b.y + b.height / 2);
  await expect(titolo).toHaveText(/2\/9/);
  await tap(pannello.getByRole("button", { name: /Matita/ }));
  // 2. Curva: un tocco sul numero 5, poi il cursore trascinato a destra
  await tap(num(4));
  const c = (await page.getByRole("slider", { name: "Curva dei tratti selezionati" }).boundingBox())!;
  await trascina(...centro(c), c.x + c.width - 2, c.y + c.height / 2);
  await expect(titolo).toHaveText(/3\/9/);
  // 3. copia: trascino sui numeri 5→8, Copia, tocco il 13, Incolla
  await trascina(...centro((await num(4).boundingBox())!), ...centro((await num(7).boundingBox())!));
  await tap(pannello.getByRole("button", { name: "Copia", exact: true }));
  await tap(num(12));
  await tap(pannello.getByRole("button", { name: "Incolla", exact: true }));
  await expect(titolo).toHaveText(/4\/9/);
  // 4. il taglio: griglia Battiti, un tocco in basso sul 4° battito della battuta 8
  await tap(pannello.getByRole("button", { name: "Battiti", exact: true }));
  await tap(page.getByRole("slider", { name: /^Battuta 8, battito 4: filtro/ }), 0.5, 0.95);
  await expect(titolo).toHaveText(/5\/9/);
  await tap(pannello.getByRole("button", { name: "Battute", exact: true }));
  // 5. la pompa: Volume, Chords, trascino sui numeri 2→3, Forma → Pompa
  await tap(pannello.locator(".hw-btn", { hasText: "Volume" }));
  await page.locator("#auto-target").selectOption("chords");
  await num(1).scrollIntoViewIfNeeded(); // la griglia era scorsa fino alla battuta 13: si torna all'inizio
  await page.waitForTimeout(250);
  await trascina(...centro((await num(1).boundingBox())!), ...centro((await num(2).boundingBox())!));
  await page.waitForTimeout(250);
  await page.getByRole("combobox", { name: "Forma sulle battute selezionate" }).selectOption("pompa");
  await expect(titolo).toHaveText(/6\/9/);
  // 6. la coda di delay del lead: due tocchi, basso sulla 7 e alto sulla 8
  await tap(pannello.locator(".hw-btn", { hasText: "Send" }));
  await page.locator("#auto-target").selectOption("lead");
  await page.locator("#auto-send").selectOption("dly");
  await tap(f(6), 0.5, 0.97);
  await tap(f(7), 0.5, 0.1);
  await expect(titolo).toHaveText(/7\/9/);
  // 7. Mixer (la pagina ci arriva da sola): FX di Chords, Auto filter, Depth a 0 trascinando la manopola in giù
  await fermo();
  await tap(page.getByRole("button", { name: "Plugin di Chords", exact: true }));
  await page.locator("#slot-0").selectOption("autofilter");
  const depth = page.locator(".hw-rack").getByRole("slider", { name: /^Depth/ });
  await depth.scrollIntoViewIfNeeded();
  const d = (await depth.boundingBox())!;
  await trascina(...centro(d), d.x + d.width / 2, d.y + d.height / 2 + 220);
  await expect(depth).toHaveAttribute("aria-valuenow", "0");
  await expect(titolo).toHaveText(/8\/9/);
  // 8. di nuovo in Auto: Plugin (l'Auto filter di Chords, Cutoff), basso sulla 1 e alto sulla 8
  await fermo();
  await tap(pannello.locator(".hw-btn", { hasText: "Plugin" }));
  await tap(f(0), 0.5, 0.97);
  await tap(f(7), 0.5, 0.05);
  await expect(titolo).toHaveText(/9\/9/);
  // 9. Song e Play
  await tap(page.locator(".hw-pat-song").first());
  await tap(page.getByRole("button", { name: /Play/ }).first());
  await expect(page.locator(".ds-lesson")).toContainText("Lezione finita");
  await tap(page.getByRole("button", { name: /Stop/ }).first());
  expect(err).toEqual([]);
});

// un tocco al centro di un elemento, dopo averlo portato sopra la scheda della lezione se ci finiva sotto (come scorrerebbe una persona)
async function tocco(page: Page) {
  const { tocca, trascina } = await dito(page);
  const sopra = async (l: Locator) => {
    await page.waitForTimeout(250);
    await l.scrollIntoViewIfNeeded();
    let b = (await l.boundingBox())!;
    const card = await page.locator(".ds-lesson").boundingBox();
    if (card && b.y + b.height > card.y) {
      await page.evaluate((dy) => scrollBy(0, dy), b.y - 250);
      await page.waitForTimeout(200);
      b = (await l.boundingBox())!;
    }
    return b;
  };
  return {
    tap: async (l: Locator) => {
      await tocca(...centro(await sopra(l)));
      await page.waitForTimeout(150);
    },
    giu: async (l: Locator, dx: number, dy: number) => {
      const b = await sopra(l);
      await trascina(...centro(b), b.x + b.width / 2 + dx, b.y + b.height / 2 + dy);
    },
  };
}

test("lezione 1 col dito: kick, clap e hat sugli step, Play, Swing con la manopola", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { tap, giu } = await tocco(page);
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Il primo groove" }).click();
  const k = (d: string, i: number) => page.locator(`[data-panel="beat"] [data-row="${d}"] .hw-key`).nth(i);
  for (const i of [0, 4, 8, 12]) await tap(k("kick", i));
  await expect(titolo).toHaveText(/2\/5/);
  for (const i of [4, 12]) await tap(k("clap", i));
  await expect(titolo).toHaveText(/3\/5/);
  for (const i of [2, 6, 10, 14]) await tap(k("hat", i));
  await expect(titolo).toHaveText(/4\/5/);
  await tap(page.getByRole("button", { name: /Play$/ }).first());
  await expect(titolo).toHaveText(/5\/5/);
  await tap(page.getByRole("button", { name: /Stop$/ }).first());
  await giu(page.getByRole("slider", { name: "Swing" }), 0, -60);
  await expect(page.locator(".ds-lesson")).toContainText("Lezione finita");
  expect(err).toEqual([]);
});

test("lezione 8 col dito: + Sample, due colpi, il taglio sulla forma d'onda, Adatta al tempo, un effetto, Play", async ({ page }) => {
  const err = errori(page);
  const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";
  await apri(page);
  await page.route("**/rest/v1/samples*", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([{ id: "s1", nome: "Vox chop", durata: 1.5, path: PATH }]) }),
  );
  await page.route("**/storage/v1/object/sign/samples/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: `/object/sign/samples/${PATH}?token=t` }) }),
  );
  await page.route(`**/storage/v1/object/sign/samples/${PATH}?token=t`, (r) => r.fulfill({ status: 200, contentType: "audio/wav", body: melodia([72, 76, 79], 0.5) }));
  const { tap } = await tocco(page);
  const titolo = page.locator(".ds-lesson .ds-lesson-title");
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Il tuo primo sample" }).click();
  await tap(page.getByRole("button", { name: "+ Sample" }));
  await tap(page.getByRole("dialog", { name: "Sample 1" }).getByRole("button", { name: /Vox chop/ }));
  await expect(titolo).toHaveText(/2\/6/);
  await tap(page.getByRole("dialog").getByRole("button", { name: "Chiudi" }));
  const riga = page.locator('[data-panel="beat"] [data-row="smp1"]');
  await tap(riga.getByRole("button", { name: "Vox chop step 3", exact: true }));
  await tap(riga.getByRole("button", { name: "Vox chop step 11", exact: true }));
  await expect(titolo).toHaveText(/3\/6/);
  // il pannello del sample: il bordo destro della forma d'onda trascinato a metà col dito
  await tap(riga.locator(".hw-seq-name"));
  const onda = page.locator("canvas.ds-onda-sample");
  await expect(onda).toBeVisible();
  const b = (await onda.boundingBox())!;
  const { trascina } = await dito(page);
  await trascina(b.x + b.width - 2, b.y + b.height / 2, b.x + b.width / 2, b.y + b.height / 2);
  await expect(page.getByRole("dialog")).toContainText(/Suona da 0,00 s a 0,7\d s/);
  await expect(titolo).toHaveText(/4\/6/);
  await tap(page.getByRole("dialog").getByRole("button", { name: /^½/ }));
  await expect(titolo).toHaveText(/5\/6/);
  await tap(page.getByRole("dialog").getByRole("button", { name: "Chiudi" }));
  await tap(page.getByRole("button", { name: "Plugin di Vox chop", exact: true }));
  await page.locator("#slot-0").selectOption("delay");
  await expect(titolo).toHaveText(/6\/6/);
  await tap(page.getByRole("button", { name: /Play$/ }).first());
  await expect(page.locator(".ds-lesson")).toContainText("Lezione finita");
  await tap(page.getByRole("button", { name: /Stop$/ }).first());
  expect(err).toEqual([]);
});

test("la scheda della lezione sul telefono è bassa: niente puntini, intro su due righe che si apre col dito", async ({ page }) => {
  const err = errori(page);
  await apri(page);
  const { tocca } = await dito(page);
  await page.getByRole("button", { name: "Impara", exact: true }).first().click();
  await page.locator(".ds-learn-list button", { hasText: "Registra la tua voce" }).click();
  const scheda = page.locator(".ds-lesson");
  const intro = scheda.locator(".ds-lesson-intro");
  await expect(scheda.locator(".ds-tour-dots")).toBeHidden();
  // l'intro è tagliata a due righe (il testo intero è più alto della scatola)
  const corta = await intro.evaluate((e) => [e.clientHeight, e.scrollHeight]);
  expect(corta[1]).toBeGreaterThan(corta[0] + 10);
  expect((await scheda.boundingBox())!.height).toBeLessThan(220);
  await tocca(...centro((await intro.boundingBox())!));
  await expect(intro).toHaveAttribute("aria-expanded", "true");
  const tutta = await intro.evaluate((e) => [e.clientHeight, e.scrollHeight]);
  expect(tutta[1]).toBeLessThanOrEqual(tutta[0] + 1);
  // dal secondo passo niente intro: la scheda sta sotto i 150 px
  await page.waitForTimeout(250);
  await tocca(...centro((await scheda.getByRole("button", { name: "Salta" }).boundingBox())!));
  await expect(intro).toHaveCount(0);
  expect((await scheda.boundingBox())!.height).toBeLessThan(150);
  expect(err).toEqual([]);
});

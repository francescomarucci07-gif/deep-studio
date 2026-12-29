// Aiuti comuni dei test nel browser: aprire lo studio di prova senza rete e leggere lo stato della griglia.
import { readFile } from "node:fs/promises";
import { expect, type Page } from "@playwright/test";

export type Progetto = "starter" | "empty" | "user" | "export" | "tour" | "segnala" | "pesto" | "send" | "ascolta" | "progetti" | "sample" | "sample-link" | "sample-mp3" | "ascolta-sample" | "esercizio" | "esercizio-loggato" | "esercizio-copiato" | "studente" | "consegne" | "account" | "studio" | "segnalazioni" | "consumi" | "nuova" | "analisi" | "analisi-errore" | `modello-${string}`;

// apre lo studio con un progetto; il database e il coach rispondono finti, il tour è già visto (tranne con "tour")
// prima: rotte in più da registrare prima di aprire la pagina (vincono su quelle qui sotto, registrate prima)
export async function apri(page: Page, p: Progetto = "starter", prima?: () => Promise<unknown>) {
  await page.route("**/rest/v1/**", (r) => r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  await page.route("**/api/coach/**", (r) => r.fulfill({ status: 200, contentType: "text/plain", body: "Ok, ti spiego." }));
  await page.route("**/api/voce**", (r) => r.fulfill({ status: 503, body: "" }));
  await prima?.();
  if (p !== "tour") await page.addInitScript(() => localStorage.setItem("ds-tour-visto", "1"));
  await page.goto(`/prova-studio?p=${p}`, { waitUntil: "networkidle" });
}

export const vista = (page: Page, nome: "Beat" | "Roll" | "Song" | "Mixer" | "Auto") =>
  page.locator(".hw-view", { hasText: nome }).click();

// una riga del Beat come stringa: x = colpo, . = vuoto
export async function rigaBeat(page: Page, riga: string) {
  const k = page.locator(`[data-panel="beat"] [data-row="${riga}"] .hw-key`);
  return (await k.evaluateAll((els) => els.map((e) => (e.getAttribute("aria-pressed") === "true" ? "x" : ".")))).join("");
}

// tutte le note del Roll: "Do5@1(2)" = Do5 sullo step 1, lunga 2; "*" = selezionata
export async function noteRoll(page: Page) {
  return page.locator('.daw-roll .daw-cell[aria-pressed="true"]').evaluateAll((els) =>
    els.map((e) => {
      const n = e.closest(".daw-roll-row")!.querySelector(".daw-key")!.textContent;
      let len = 1;
      let x = e.nextElementSibling as HTMLElement | null;
      while (x && x.dataset.tail === "true") {
        len++;
        x = x.nextElementSibling as HTMLElement | null;
      }
      return `${n}@${Number((e as HTMLElement).dataset.step) + 1}${len > 1 ? `(${len})` : ""}${(e as HTMLElement).dataset.selected === "true" ? "*" : ""}`;
    }),
  );
}

// la cella del Roll per nota e step (step da 0)
export const cella = (page: Page, nota: string, step: number) =>
  page
    .locator(".daw-roll-row")
    .filter({ has: page.locator(".daw-key", { hasText: new RegExp(`^${nota}$`) }) })
    .locator(`.daw-cell[data-step="${step}"]`);

// quanto scorre una parte dello studio (0 = ci sta tutta)
export const scorre = (page: Page, sel: string) =>
  page.evaluate((s) => {
    const e = document.querySelector(s)!;
    return e.scrollHeight - e.clientHeight;
  }, sel);

// raccoglie gli errori della pagina: alla fine del test devono essere zero
export function errori(page: Page) {
  const list: string[] = [];
  page.on("pageerror", (e) => list.push(e.message));
  return list;
}

// un export dal menu ⤓ Export: nome del file e byte
export async function scarica(page: Page, voce: string) {
  await page.locator(".hw-export > .hw-btn").click();
  const arriva = page.waitForEvent("download", { timeout: 120_000 });
  await page.locator(".hw-export-menu button", { hasText: voce }).click();
  const d = await arriva;
  return { nome: d.suggestedFilename(), dati: await readFile((await d.path())!) };
}

// l'intestazione di un WAV: canali, bit, frequenza, durata
export function wav(b: Buffer) {
  expect(b.toString("ascii", 0, 4)).toBe("RIFF");
  expect(b.toString("ascii", 8, 12)).toBe("WAVE");
  let i = 12;
  let fmt = { ch: 0, rate: 0, bits: 0 };
  while (i < b.length - 8) {
    const id = b.toString("ascii", i, i + 4);
    const size = b.readUInt32LE(i + 4);
    if (id === "fmt ") fmt = { ch: b.readUInt16LE(i + 10), rate: b.readUInt32LE(i + 12), bits: b.readUInt16LE(i + 22) };
    if (id === "data") {
      // il picco: il campione a 24 bit più forte, da 0 a 1
      let peak = 0;
      for (let k = i + 8; k + 2 < i + 8 + size; k += 3) peak = Math.max(peak, Math.abs(b.readIntLE(k, 3)));
      return { ...fmt, sec: size / (fmt.rate * fmt.ch * (fmt.bits / 8)), peak: peak / 2 ** 23 };
    }
    i += 8 + size;
  }
  throw new Error("WAV senza dati");
}

// un WAV mono 16 bit con note pure (un po' di armoniche, attacco e rilascio morbidi), mezzo secondo ciascuna
export function melodia(midi: number[], noteSec = 0.5, rate = 22050) {
  const n = Math.round(midi.length * noteSec * rate);
  const data = Buffer.alloc(44 + n * 2);
  data.write("RIFF", 0);
  data.writeUInt32LE(36 + n * 2, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("data", 36);
  data.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const k = Math.floor(t / noteSec);
    const local = t - k * noteSec;
    const f = 440 * 2 ** ((midi[k] - 69) / 12);
    const env = Math.min(1, local / 0.01) * Math.min(1, (noteSec - local) / 0.05);
    const v = 0.5 * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32000), 44 + i * 2);
  }
  return data;
}


// il primo campione forte di un WAV 24 bit (in campioni dall'inizio)
export function attacco(b: Buffer) {
  let i = 12;
  while (b.toString("ascii", i, i + 4) !== "data") i += 8 + b.readUInt32LE(i + 4);
  const ch = 2;
  for (let k = i + 8, n = 0; k + 2 < b.length; k += 3 * ch, n++) if (Math.abs(b.readIntLE(k, 3)) > 0.05 * 0x7fffff) return n;
  return -1;
}

// il dito sul telefono: eventi touch veri di Chromium (servono hasTouch e isMobile nel test). trascina(da, a) in 8 passi;
// tocca(x, y) = appoggia e alza.
export async function dito(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const trascina = async (x0: number, y0: number, x1: number, y1: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    // alla velocità di un dito (un movimento per fotogramma, una pausa prima di alzarlo): un trascinamento istantaneo per il
    // browser è una spinta velocissima, e il tocco subito dopo serve solo a fermarla (niente clic), come sui telefoni veri
    for (let i = 1; i <= 8; i++) {
      await page.waitForTimeout(16);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8 }] });
    }
    await page.waitForTimeout(60);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  const tocca = async (x: number, y: number) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  return { trascina, tocca };
}
export const centro = (b: { x: number; y: number; width: number; height: number }) => [b.x + b.width / 2, b.y + b.height / 2] as const;

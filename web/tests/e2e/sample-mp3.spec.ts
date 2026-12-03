// Un sample salvato in MP3 suona a tempo: il "silenzio nascosto" all'inizio dell'MP3 (25 ms con Chrome) viene tolto
// quando il file si apre (lib/daw/mp3.ts). Controllo l'attacco nello stem del canale Sample.
import { expect, test } from "@playwright/test";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { apri, errori, scarica } from "./aiuto";

const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.mp3";

// un colpo di 0,2 s che parte dal primo campione, in MP3 128 kbps
async function colpoMp3() {
  // il pacchetto per Node (require) non esporta niente: carico la versione ESM dal suo file
  const { Mp3Encoder } = await import(pathToFileURL(join(process.cwd(), "node_modules/@breezystack/lamejs/dist/lamejs.js")).href);
  const rate = 44100;
  const x = new Int16Array(rate / 2);
  for (let i = 0; i < rate / 5; i++) x[i] = Math.round(Math.sin((2 * Math.PI * 220 * i) / rate) * 24000 * (1 - i / (rate / 5)));
  const enc = new Mp3Encoder(1, rate, 128);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < x.length; i += 1152) parts.push(enc.encodeBuffer(x.subarray(i, i + 1152)));
  parts.push(enc.flush());
  return Buffer.concat(parts.map((p) => Buffer.from(p)));
}

// il primo campione forte di un WAV 24 bit (in campioni dall'inizio)
function attacco(b: Buffer) {
  let i = 12;
  while (b.toString("ascii", i, i + 4) !== "data") i += 8 + b.readUInt32LE(i + 4);
  const ch = 2;
  for (let k = i + 8, n = 0; k + 2 < b.length; k += 3 * ch, n++) if (Math.abs(b.readIntLE(k, 3)) > 0.05 * 0x7fffff) return n;
  return -1;
}

test("sample MP3: l'attacco cade sul beat (silenzio nascosto tolto)", async ({ page }) => {
  const err = errori(page);
  await page.route("**/storage/v1/object/sign/samples/**", (r) =>
    r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ signedURL: `/object/sign/samples/${PATH}?token=t` }) }),
  );
  const mp3 = await colpoMp3();
  await page.route(`**/storage/v1/object/sign/samples/${PATH}?token=t`, (r) => r.fulfill({ status: 200, contentType: "audio/mpeg", body: mp3 }));
  await apri(page, "sample-mp3");
  const stem = (await scarica(page, "Stem")).dati;
  let wav: Buffer | null = null;
  for (let i = 0; stem.readUInt32LE(i) === 0x04034b50; ) {
    const size = stem.readUInt32LE(i + 18);
    const len = stem.readUInt16LE(i + 26);
    if (stem.toString("utf8", i + 30, i + 30 + len).endsWith("Vox chop.wav")) wav = stem.subarray(i + 30 + len, i + 30 + len + size);
    i += 30 + len + size;
  }
  expect(wav).not.toBeNull();
  // il render comincia 0,05 s dopo l'inizio (2205 campioni): lì c'è lo step 1. Senza il taglio sarebbe ~1105 campioni dopo.
  const a = attacco(wav!);
  expect(Math.abs(a - 2205), `attacco al campione ${a}`).toBeLessThan(150);
  expect(err).toEqual([]);
});

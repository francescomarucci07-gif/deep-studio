import { describe, expect, it } from "vitest";
import { detectPitch, intonation, nearestNote, tuneVoice } from "../../lib/daw/pitch";

const SR = 44100;
const LA_MINORE = { root: 9, mode: "minore" as const };

// una "voce" finta: fondamentale con qualche armonica, frequenza che può cambiare nel tempo
function voce(freq: (t: number) => number, sec = 1) {
  const x = new Float32Array(Math.round(SR * sec));
  let ph = 0;
  for (let i = 0; i < x.length; i++) {
    ph += (2 * Math.PI * freq(i / SR)) / SR;
    x[i] = 0.3 * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph));
  }
  return x;
}

// la frequenza media misurata, lontano dai bordi
function media(x: Float32Array) {
  const { f0 } = detectPitch(x, SR);
  const mid = Array.from(f0.slice(Math.floor(f0.length * 0.2), Math.floor(f0.length * 0.8))).filter((f) => f > 0);
  return mid.reduce((a, b) => a + b, 0) / mid.length;
}

describe("intonazione", () => {
  it("trova la nota di una voce, e niente nel silenzio", () => {
    expect(media(voce(() => 220))).toBeCloseTo(220, 0);
    expect(media(voce(() => 450))).toBeCloseTo(450, 0);
    expect(detectPitch(new Float32Array(SR), SR).f0.every((f) => f === 0)).toBe(true);
  });

  it("la nota della scala più vicina", () => {
    expect(nearestNote(69.3, LA_MINORE)).toBe(69); // La
    expect(nearestNote(70.4, LA_MINORE)).toBe(71); // Sib non è in La minore: Si
    expect(nearestNote(70.4)).toBe(70); // senza scala: il semitono
  });

  it("dice quanto è stonata: 450 Hz sono 39 cent sopra il La", () => {
    expect(intonation(detectPitch(voce(() => 450), SR), LA_MINORE)?.cents).toBeGreaterThan(35);
    expect(intonation(detectPitch(voce(() => 440), SR), LA_MINORE)?.cents).toBeLessThan(3);
  });

  it("con forza piena porta 450 Hz a 440 Hz e la durata resta la stessa", () => {
    const x = voce(() => 450);
    const { data, prima } = tuneVoice(x, SR, { key: LA_MINORE, strength: 1, speedMs: 0 });
    expect(data.length).toBe(x.length);
    expect(prima?.cents).toBeGreaterThan(35);
    expect(media(data)).toBeGreaterThan(437);
    expect(media(data)).toBeLessThan(443);
  });

  it("anche verso il basso, e a metà forza fa metà strada", () => {
    const giu = tuneVoice(voce(() => 255), SR, { key: LA_MINORE, strength: 1, speedMs: 0 }).data; // Do3 = 261,6
    expect(media(giu)).toBeCloseTo(261.6, -0.5);
    const meta = tuneVoice(voce(() => 450), SR, { key: LA_MINORE, strength: 0.5, speedMs: 0 }).data;
    expect(media(meta)).toBeGreaterThan(442);
    expect(media(meta)).toBeLessThan(448);
  });

  it("con forza zero il suono non cambia", () => {
    const x = voce(() => 450);
    const y = tuneVoice(x, SR, { key: LA_MINORE, strength: 0, speedMs: 0 }).data;
    let diff = 0;
    let tot = 0;
    for (let i = SR * 0.1; i < SR * 0.9; i++) {
      diff += (x[i] - y[i]) ** 2;
      tot += x[i] ** 2;
    }
    expect(diff / tot).toBeLessThan(0.01);
  });

  it("con vibrato e scivolate il volume resta lo stesso e l'intonazione migliora", () => {
    const x = voce((t) => 446 * 2 ** ((0.3 * Math.sin(2 * Math.PI * 5 * t)) / 12), 2); // vibrato di ±30 cent intorno a +23 cent
    const y = tuneVoice(x, SR, { key: LA_MINORE, strength: 1, speedMs: 25 }).data;
    const rms = (a: Float32Array) => Math.sqrt(a.slice(SR * 0.2, SR * 1.8).reduce((s, v) => s + v * v, 0) / (SR * 1.6));
    expect(rms(y) / rms(x)).toBeGreaterThan(0.9);
    expect(rms(y) / rms(x)).toBeLessThan(1.1);
    const prima = intonation(detectPitch(x, SR), LA_MINORE)!.cents;
    const dopo = intonation(detectPitch(y, SR), LA_MINORE)!.cents;
    expect(dopo).toBeLessThan(prima / 2);
  });
});

// L'ingresso per registrare: la barra del livello (picco in dB e parole).
import { describe, expect, it } from "vitest";
import { levelWord, meterFill, peakDb } from "@/lib/daw/audio-input";

describe("livello dell'ingresso", () => {
  it("il picco in dB", () => {
    expect(peakDb(new Float32Array([0, 0.5, -1, 0.2]))).toBeCloseTo(0);
    expect(peakDb(new Float32Array([0.1, -0.05]))).toBeCloseTo(-20);
    expect(peakDb(new Float32Array(10))).toBe(-60);
  });
  it("la barra va da −60 (vuota) a 0 dB (piena)", () => {
    expect(meterFill(-60)).toBe(0);
    expect(meterFill(-30)).toBeCloseTo(0.5);
    expect(meterFill(3)).toBe(1);
  });
  it("le parole: basso, buono, forte, troppo", () => {
    expect(levelWord(-45)).toBe("basso");
    expect(levelWord(-18)).toBe("buono");
    expect(levelWord(-4)).toBe("forte");
    expect(levelWord(-0.5)).toBe("troppo");
  });
});

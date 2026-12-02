// Lo stretch WSOLA: la durata cambia, il tono no.
import { describe, expect, it } from "vitest";
import { wsola } from "@/lib/daw/stretch";

const RATE = 44100;
const sine = (f: number, sec: number) => Float32Array.from({ length: Math.round(RATE * sec) }, (_, i) => 0.5 * Math.sin((2 * Math.PI * f * i) / RATE));
// la frequenza dai passaggi per lo zero, nella parte centrale (lontano dai bordi)
function freq(x: Float32Array) {
  const a = Math.floor(x.length * 0.2), b = Math.floor(x.length * 0.8);
  let z = 0;
  for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) z++;
  return z / ((b - a) / RATE);
}
const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

describe("wsola", () => {
  for (const factor of [2, 0.5, 1.33]) {
    it(`× ${factor}: dura ${factor} volte tanto e resta un La a 440 Hz`, () => {
      const x = sine(440, 1);
      const y = wsola(x, factor);
      expect(y.length).toBe(Math.round(x.length * factor));
      expect(Math.abs(freq(y) - 440)).toBeLessThan(8);
      expect(rms(y.slice(Math.floor(y.length * 0.1), Math.floor(y.length * 0.9)))).toBeGreaterThan(rms(x) * 0.8);
    });
  }
  it("un suono cortissimo si adatta comunque alla durata", () => {
    expect(wsola(sine(440, 0.02), 2).length).toBe(Math.round(RATE * 0.02 * 2));
  });
});

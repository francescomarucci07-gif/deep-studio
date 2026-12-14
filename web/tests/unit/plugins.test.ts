import { describe, expect, it } from "vitest";
import { deessCurve, deessReduction, defaultSlot, fromUnit, normalizeSlot, pluginParams, toUnit } from "../../lib/daw/plugins";

describe("de-esser", () => {
  it("sotto la soglia non tocca niente, sopra toglie 3/4 di quello che sfora, mai oltre il massimo", () => {
    expect(deessReduction(-40, -30, 8)).toBe(0);
    expect(deessReduction(-26, -30, 8)).toBeCloseTo(3);
    expect(deessReduction(-6, -30, 8)).toBe(8);
    expect(deessReduction(-6, -30, 0)).toBe(0);
  });

  it("la curva: 0 sotto la soglia, poi scende fino a -max dB", () => {
    const c = deessCurve(-30, 8);
    const at = (x: number) => c[Math.round(((x + 1) / 2) * (c.length - 1))];
    expect(at(0)).toBe(0);
    expect(at(-0.5)).toBe(0); // l'inviluppo non è mai negativo: niente riduzione
    expect(at(0.01)).toBe(0); // circa -36 dB di picco
    expect(at(0.9)).toBeCloseTo(10 ** (-8 / 20) - 1, 4);
    for (let i = 1; i < c.length; i++) expect(c[i]).toBeLessThanOrEqual(c[i - 1] + 1e-7);
  });

  it("si salva come gli altri plugin, con le manopole dentro i limiti", () => {
    expect(defaultSlot("deesser").params).toEqual({ freq: 5500, threshold: -30, range: 8 });
    expect(normalizeSlot({ type: "deesser", on: true, params: { freq: 20000, threshold: -80, range: 6 } })?.params).toEqual({
      freq: 10000,
      threshold: -50,
      range: 6,
    });
  });
});

describe("manopole delle frequenze in ottave", () => {
  const cutoff = pluginParams("autofilter").find((q) => q.id === "cutoff")!;
  const mix = pluginParams("autofilter").find((q) => q.id === "depth")!;
  it("a metà corsa il cutoff è a metà in ottave (~1100 Hz), non a metà in Hz", () => {
    expect(cutoff.log).toBe(true);
    expect(fromUnit(cutoff, 0.5)).toBe(1095);
    expect(fromUnit(cutoff, 0)).toBe(100);
    expect(fromUnit(cutoff, 1)).toBe(12000);
    // ogni ottava occupa lo stesso tratto di manopola
    expect(toUnit(cutoff, 400) - toUnit(cutoff, 200)).toBeCloseTo(toUnit(cutoff, 4000) - toUnit(cutoff, 2000));
    expect(fromUnit(cutoff, toUnit(cutoff, 1500))).toBe(1500);
  });
  it("le altre manopole restano lineari", () => {
    expect(mix.log).toBeUndefined();
    expect(fromUnit(mix, 0.5)).toBe(0.5);
  });
});

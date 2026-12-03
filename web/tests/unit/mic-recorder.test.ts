// Registrare nella Song: i pezzi del microfono messi in fila dall'istante giusto, e la coda di silenzio tolta.
import { describe, expect, it } from "vitest";
import { takeFrom } from "@/lib/daw/mic-recorder";
import { trimEnd } from "@/lib/daw/samples";

const R = 1000; // 1000 campioni al secondo: i conti si leggono a occhio
const chunk = (t: number, n: number, v: number) => ({ t, data: new Float32Array(n).fill(v) });

describe("takeFrom", () => {
  it("parte dal campione dell'istante chiesto", () => {
    const out = takeFrom([chunk(10, 100, 1), chunk(10.1, 100, 2)], 10.05, R);
    expect(out.length).toBe(150);
    expect(out[0]).toBe(1);
    expect(out[49]).toBe(1);
    expect(out[50]).toBe(2);
  });
  it("mette silenzio davanti se l'istante è prima del microfono", () => {
    const out = takeFrom([chunk(10, 100, 1)], 9.98, R);
    expect(out.length).toBe(120);
    expect(out[19]).toBe(0);
    expect(out[20]).toBe(1);
  });
  it("un buco tra i pezzi resta silenzio, al suo posto", () => {
    const out = takeFrom([chunk(0, 10, 1), chunk(0.02, 10, 1)], 0, R);
    expect(out.length).toBe(30);
    expect(out[15]).toBe(0);
    expect(out[25]).toBe(1);
  });
  it("niente pezzi = niente audio", () => {
    expect(takeFrom([], 0, R).length).toBe(0);
  });
});

describe("trimEnd", () => {
  it("toglie solo il silenzio in fondo, con 10 ms di margine", () => {
    const d = new Float32Array(44100);
    d.fill(0.5, 0, 22050);
    const out = trimEnd(d, 44100);
    expect(out.length).toBe(22050 + 441);
    // il silenzio davanti resta: tiene la registrazione a tempo
    const d2 = new Float32Array(1000);
    d2[500] = 0.5;
    expect(trimEnd(d2, 44100)[500]).toBe(0.5);
  });
  it("tutto silenzio = vuoto", () => {
    expect(trimEnd(new Float32Array(500), 44100).length).toBe(0);
  });
});

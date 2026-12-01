// I sample propri: silenzio tolto, WAV 16 bit mono giusto.
import { describe, expect, it } from "vitest";
import { encodeWav16, mb, trimSilence, SAMPLE_RATE } from "@/lib/daw/samples";

describe("sample", () => {
  it("toglie il silenzio prima e dopo, con 10 ms di respiro", () => {
    const d = new Float32Array(SAMPLE_RATE); // un secondo
    for (let i = 22050; i < 26460; i++) d[i] = 0.5; // 0,1 s di suono a metà
    const t = trimSilence(d);
    expect(t.length).toBe(4410 + 2 * 441);
    expect(t[441]).toBe(0.5);
    expect(trimSilence(new Float32Array(1000)).length).toBe(0); // tutto silenzio
  });

  it("WAV 16 bit mono 44,1 kHz con l'intestazione giusta", () => {
    const b = Buffer.from(encodeWav16(new Float32Array([0, 1, -1, 0.5])));
    expect(b.toString("ascii", 0, 4)).toBe("RIFF");
    expect(b.toString("ascii", 8, 12)).toBe("WAVE");
    expect(b.readUInt16LE(22)).toBe(1); // mono
    expect(b.readUInt32LE(24)).toBe(44100);
    expect(b.readUInt16LE(34)).toBe(16);
    expect(b.readUInt32LE(40)).toBe(8);
    expect([0, 1, 2, 3].map((i) => b.readInt16LE(44 + i * 2))).toEqual([0, 32767, -32768, 16384]);
  });

  it("i pesi in KB e MB con la virgola", () => {
    expect([mb(0), mb(35324), mb(132344), mb(1.2 * 1024 * 1024), mb(120 * 1024 * 1024)]).toEqual(["0 KB", "34 KB", "129 KB", "1,2 MB", "120 MB"]);
  });
});

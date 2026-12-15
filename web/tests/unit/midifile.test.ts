// L'export MIDI: un file .mid standard che FL Studio legge.
import { describe, expect, it } from "vitest";
import { projectToMidi } from "@/lib/daw/midifile";
import { normalize, starterProject } from "@/lib/daw/project";

// legge le tracce e le note accese (nota, forza, canale, tick)
function parse(bytes: Uint8Array) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (o: number) => String.fromCharCode(...bytes.slice(o, o + 4));
  expect(text(0)).toBe("MThd");
  const tracks = dv.getUint16(10);
  const ppq = dv.getUint16(12);
  let pos = 14;
  const out: { name: string; on: { tick: number; note: number; vel: number; ch: number }[]; tempo?: number }[] = [];
  for (let t = 0; t < tracks; t++) {
    expect(text(pos)).toBe("MTrk");
    const len = dv.getUint32(pos + 4);
    let i = pos + 8;
    const end = i + len;
    let tick = 0;
    const tr: (typeof out)[number] = { name: "", on: [] };
    const vlq = () => {
      let n = 0;
      for (;;) {
        const c = bytes[i++];
        n = (n << 7) | (c & 0x7f);
        if (c < 0x80) return n;
      }
    };
    while (i < end) {
      tick += vlq();
      const st = bytes[i++];
      if (st === 0xff) {
        const type = bytes[i++];
        const l = vlq();
        if (type === 0x03) tr.name = new TextDecoder().decode(bytes.slice(i, i + l));
        if (type === 0x51) tr.tempo = Math.round(60_000_000 / ((bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2]));
        i += l;
      } else if ((st & 0xf0) === 0x90 || (st & 0xf0) === 0x80) {
        const note = bytes[i++], vel = bytes[i++];
        if ((st & 0xf0) === 0x90 && vel > 0) tr.on.push({ tick, note, vel, ch: st & 0x0f });
      } else i += 1; // program change
    }
    out.push(tr);
    pos = end;
  }
  return { ppq, tracks: out };
}

const trk = (tracks: ReturnType<typeof parse>["tracks"], name: string) => tracks.find((t) => t.name === name)!;

describe("projectToMidi", () => {
  it("il Lead 2 ha la sua traccia sul canale 4, con lunghezze e velocity sue", () => {
    const p = normalize({ version: 2, patterns: { A: { lead: [[72]], lead2: [[], [], [79, 84]], len: { "m2:79": 4 }, vel: { m2: 1 } } } });
    const { tracks } = parse(projectToMidi(p, ["A"]));
    expect(trk(tracks, "Lead").on.map((n) => [n.tick, n.note, n.ch])).toEqual([[0, 72, 1]]);
    expect(trk(tracks, "Lead 2").on.map((n) => [n.tick, n.note, n.vel, n.ch])).toEqual([
      [48, 79, 127, 3],
      [48, 84, 127, 3],
    ]);
  });

  it("tom e shaker: note General MIDI 47 e 70 sul canale 10", () => {
    const p = normalize({ version: 2, patterns: { A: { drums: { tom: [true], shaker: [false, true] } } } });
    const drums = trk(parse(projectToMidi(p, ["A"])).tracks, "Drums").on;
    expect(drums.map((d) => [d.tick, d.note, d.ch])).toEqual([
      [0, 47, 9],
      [24, 70, 9],
    ]);
  });

  it("solo le tracce degli strumenti che suonano (niente Bass e Lead 2 vuoti in FL)", () => {
    const p = normalize({ version: 2, patterns: { A: { lead: [[72]], drums: { kick: [true] } } } });
    expect(parse(projectToMidi(p, ["A"])).tracks.map((t) => t.name)).toEqual(["Deep Studio", "Lead", "Drums"]);
  });

  it("tipo 1, 96 tick per quarto, tempo, una traccia per strumento", () => {
    const p = { ...starterProject(), bpm: 120 };
    const { ppq, tracks } = parse(projectToMidi(p, ["A"]));
    expect(ppq).toBe(96);
    expect(tracks.map((t) => t.name)).toEqual(["Deep Studio", "Bass", "Chords", "Drums"]);
    expect(tracks[0].tempo).toBe(120);
  });

  it("la batteria va sul canale 10 con le note General MIDI e la velocity", () => {
    const p = normalize({ version: 2, patterns: { A: { drums: { kick: [true], hat: [false, false, true] }, vel: { hat2: 0.4 } } } });
    const drums = trk(parse(projectToMidi(p, ["A"])).tracks, "Drums").on;
    expect(drums).toEqual([
      { tick: 0, note: 36, vel: 102, ch: 9 },
      { tick: 48, note: 42, vel: 51, ch: 9 },
    ]);
  });

  it("i canali Sample: una traccia col nome del sample, Do5 più il Tono, canali 5–8", () => {
    const u = "11111111-2222-4333-8444-555555555555";
    const slot = (nome: string, pitch: number) => ({ id: u, path: `${u}/${u}.mp3`, nome, durata: 1, start: 0, end: 0, pitch });
    const p = normalize({
      version: 2,
      samples: { smp1: slot("Vocal chop", 0), smp3: slot("Stab", -5) },
      // smp2 ha colpi ma nessun sample: non esce
      patterns: { A: { smp: { smp1: [true, false, false, false, true], smp2: [true], smp3: [false, false, true] } } },
    });
    const { tracks } = parse(projectToMidi(p, ["A"]));
    expect(tracks.map((t) => t.name)).toEqual(["Deep Studio", "Vocal chop", "Stab"]);
    expect(trk(tracks, "Vocal chop").on.map((n) => [n.tick, n.note, n.ch])).toEqual([
      [0, 60, 4],
      [96, 60, 4],
    ]);
    expect(trk(tracks, "Stab").on.map((n) => [n.tick, n.note, n.ch])).toEqual([[48, 55, 6]]);
  });

  it("un pattern lungo suona le sue battute una dopo l'altra", () => {
    const kick = Array(32).fill(false);
    kick[0] = true; // battuta 1
    kick[20] = true; // battuta 2, step 5
    const p = normalize({ version: 2, patterns: { A: { bars: 2, drums: { kick } } } });
    const ticks = trk(parse(projectToMidi(p, ["A", "A"])).tracks, "Drums").on.map((n) => n.tick);
    expect(ticks).toEqual([0, 16 * 24 + 4 * 24]);
  });
});

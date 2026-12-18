// Le lezioni: ogni passo si controlla da solo; su un pattern vuoto nessun passo deve risultare già fatto.
import { describe, expect, it } from "vitest";
import { LESSONS, type LessonCtx } from "@/lib/daw/lessons";
import { normalize, starterProject } from "@/lib/daw/project";

const ctx = (project = normalize({ version: 2, swing: 0, sidechain: false }), extra: Partial<LessonCtx> = {}): LessonCtx => ({
  project: { ...project, patterns: { ...project.patterns, A: normalize({ version: 2 }).patterns.B } },
  editing: "A",
  playing: false,
  songMode: false,
  exported: false,
  ...extra,
});

describe("lezioni", () => {
  it("su un pattern vuoto, con lo studio fermo, nessun passo è già fatto", () => {
    const c = ctx();
    c.project.mixer.chords.out = "master";
    c.project.mixer.lead.out = "master";
    for (const l of LESSONS) for (const s of l.steps) expect(s.done(c), `${l.title}: ${s.text}`).toBe(false);
  });

  it("il primo groove: kick sui quarti, poi clap, hat, Play e swing", () => {
    const steps = LESSONS[0].steps;
    const c = ctx();
    const A = c.project.patterns.A;
    for (const i of [0, 4, 8, 12]) A.drums.kick[i] = true;
    expect(steps[0].done(c)).toBe(true);
    for (const i of [4, 12]) A.drums.clap[i] = true;
    expect(steps[1].done(c)).toBe(true);
    for (const i of [2, 6, 10, 14]) A.drums.hat[i] = true;
    expect(steps[2].done(c)).toBe(true);
    expect(steps[3].done({ ...c, playing: true })).toBe(true);
    expect(steps[4].done({ ...c, project: { ...c.project, swing: 0.1 } })).toBe(false); // il 10% di partenza non basta
    expect(steps[4].done({ ...c, project: { ...c.project, swing: 0.2 } })).toBe(true);
  });

  it("l'ultima lezione chiede un gruppo Synth vero, non il bus Drums di partenza", () => {
    const step = LESSONS[4].steps[2];
    const p = starterProject();
    expect(step.done({ ...ctx(p), project: p })).toBe(false);
    p.mixer.chords.out = "bus2";
    p.mixer.lead.out = "bus2";
    expect(step.done({ ...ctx(p), project: p })).toBe(true);
  });

  it("il mixer e i bus: mute e fader del bus Drums, bus nuovo, Chords e Lead dentro, plugin, Send del clap", () => {
    const steps = LESSONS[5].steps;
    const p = starterProject(); // la batteria nel bus Drums (bus1)
    const c = (extra: Partial<LessonCtx> = {}): LessonCtx => ({ project: p, editing: "A", playing: true, songMode: false, exported: false, ...extra });
    expect(steps[0].done(c())).toBe(false);
    p.buses.bus1.muted = true;
    expect(steps[0].done(c({ playing: false }))).toBe(false); // serve il Play, per sentirlo
    expect(steps[0].done(c())).toBe(true);
    expect(steps[1].done(c())).toBe(false); // ancora in mute
    p.buses.bus1.muted = false;
    expect(steps[1].done(c())).toBe(false); // fader a 0 dB
    p.buses.bus1.volume = 0.6;
    expect(steps[1].done(c())).toBe(true);
    expect(steps[2].done(c())).toBe(false);
    p.buses.bus2.shown = true;
    expect(steps[2].done(c())).toBe(true);
    p.mixer.chords.out = "bus2";
    expect(steps[3].done(c())).toBe(false); // manca il Lead
    p.mixer.lead.out = "bus2";
    expect(steps[3].done(c())).toBe(true);
    expect(steps[4].done(c())).toBe(false);
    p.inserts.bus2[0] = { type: "reverb", on: true, params: {} } as never;
    expect(steps[4].done(c())).toBe(true);
    expect(steps[5].done(c())).toBe(false);
    p.mixer.clap.sends = { bus2: 0.3 };
    expect(steps[5].done(c())).toBe(true);
  });
});

describe("lezione 7, il low end", () => {
  it("Sub, passa-alto su accordi e lead, compressore sul basso, kick sopra il basso, sidechain regolato, Play", () => {
    const steps = LESSONS[6].steps;
    const p = starterProject();
    const c = (extra: Partial<LessonCtx> = {}): LessonCtx => ({ project: p, editing: "A", playing: false, songMode: false, exported: false, ...extra });
    expect(steps.map((s) => s.done(c()))).toEqual([false, false, false, false, false, false, false]);
    p.bassSound = { ...p.bassSound, wave: "sub" };
    expect(steps[0].done(c())).toBe(true);
    p.fx.chords.filter = -0.5; // passa-basso: non vale
    expect(steps[1].done(c())).toBe(false);
    p.fx.chords.filter = 0.3;
    expect(steps[1].done(c())).toBe(true);
    p.fx.lead2.filter = 0.2;
    expect(steps[2].done(c())).toBe(true);
    p.inserts.bass[0] = { type: "compressor", on: false, params: {} };
    expect(steps[3].done(c())).toBe(false); // spento non vale
    p.inserts.bass[0] = { type: "compressor", on: true, params: {} };
    expect(steps[3].done(c())).toBe(true);
    p.mixer.bass.volume = 0.5;
    expect(steps[4].done(c())).toBe(true);
    expect(steps[5].done(c())).toBe(false); // il sidechain di base: 80%, 2,5 step
    p.sc = { depth: 0.95, release: 4, to: ["bass"] };
    expect(steps[5].done(c())).toBe(false); // gli accordi non pompano
    p.sc = { depth: 0.95, release: 4, to: ["bass", "chords", "lead"] };
    p.sidechain = false;
    expect(steps[5].done(c())).toBe(false); // spento
    p.sidechain = true;
    expect(steps[5].done(c())).toBe(true);
    expect(steps[6].done(c())).toBe(false); // serve il Play
    expect(steps[6].done(c({ playing: true }))).toBe(true);
  });
});

describe("lezione 8, il tuo primo sample", () => {
  it("sample scelto, 2 step, taglio, adatta al tempo, effetto sul suo canale, Play", () => {
    const steps = LESSONS[7].steps;
    const p = starterProject();
    const c = (extra: Partial<LessonCtx> = {}): LessonCtx => ({ project: p, editing: "A", playing: false, songMode: false, exported: false, ...extra });
    expect(steps.map((s) => s.done(c()))).toEqual([false, false, false, false, false, false]);
    p.samples = { smp1: { id: "x", path: "u/x.wav", nome: "Hey", durata: 1, start: 0, end: 0, pitch: 0 } };
    expect(steps[0].done(c())).toBe(true);
    p.patterns.A.smp = { smp1: Array.from({ length: 16 }, (_, i) => i === 2 || i === 10) };
    expect(steps[1].done(c())).toBe(true);
    p.samples.smp1!.end = 0.4;
    expect(steps[2].done(c())).toBe(true);
    p.samples.smp1!.fit = 1;
    expect(steps[3].done(c())).toBe(true);
    p.inserts.smp1[0] = { type: "delay", on: true, params: {} };
    expect(steps[4].done(c())).toBe(true);
    expect(steps[5].done(c({ playing: true }))).toBe(true);
  });
});

describe("lezione 9: registra la tua voce", () => {
  it("clip, filtro, EQ, compressore, delay sulla traccia Audio, poi il parere in Song", () => {
    const steps = LESSONS[8].steps;
    const p = starterProject();
    const c = (extra: Partial<LessonCtx> = {}): LessonCtx => ({ project: p, editing: "A", playing: false, songMode: true, exported: false, ...extra });
    expect(steps.some((s) => s.done(c()))).toBe(false);
    p.clips = [{ id: "c1", track: "aud2", bar: 4, sample: "s", path: "u/s.mp3", nome: "Rec", durata: 3, start: 0, end: 0, gain: 1 }];
    expect(steps[0].done(c())).toBe(true);
    p.fx.aud1.filter = 0.4; // la traccia sbagliata: lì non c'è la voce
    expect(steps[1].done(c())).toBe(false);
    p.fx.aud2.filter = 0.35;
    expect(steps[1].done(c())).toBe(true);
    p.inserts.aud2[0] = { type: "eq", on: true, params: {} };
    expect(steps[2].done(c())).toBe(true);
    expect(steps[3].done(c())).toBe(false);
    p.inserts.aud2[1] = { type: "compressor", on: false, params: {} }; // spento non vale
    expect(steps[3].done(c())).toBe(false);
    p.inserts.aud2[1].on = true;
    expect(steps[3].done(c())).toBe(true);
    p.inserts.aud2[2] = { type: "delay", on: true, params: {} };
    expect(steps[4].done(c())).toBe(true);
    expect(steps[5].done(c({ exported: true, songMode: false }))).toBe(false); // il parere sul pattern non sente la voce
    expect(steps[5].done(c({ exported: true }))).toBe(true);
  });
});

describe("lezione 10: le automazioni", () => {
  it("filtro del master che si apre, con la curva, copiato più avanti, il taglio su un battito, send che sale, Auto filter con il cutoff automatizzato, poi Play in Song", () => {
    const steps = [...LESSONS[9].steps];
    expect(steps).toHaveLength(9);
    const p = starterProject();
    const c = (extra: Partial<LessonCtx> = {}): LessonCtx => ({ project: p, editing: "A", playing: false, songMode: false, exported: false, ...extra });
    expect(steps.some((s) => s.done(c()))).toBe(false);
    // le corsie hanno un punto per battito: bars() mette ogni valore sul primo battito della sua battuta
    const bars = (a: (number | null)[]) => a.flatMap((v) => [v, null, null, null]);
    p.automation.master = bars([null, null, null, null, -0.8, null, null, -0.3]);
    expect(steps[0].done(c())).toBe(false); // non ancora aperto
    p.automation.master[28] = 0;
    expect(steps[0].done(c())).toBe(true);
    expect(steps[1].done(c())).toBe(false); // ancora dritto
    p.curves = { "automation|master": { 16: -0.5 } }; // veloce, poi si assesta: non è la curva del build
    expect(steps[1].done(c())).toBe(false);
    p.curves = { "automation|master": { 16: 0.6 } };
    expect(steps[1].done(c())).toBe(true);
    steps.splice(1, 1); // da qui gli indici di prima
    expect(steps[1].done(c())).toBe(false); // un build solo
    const _ = null;
    p.automation.master = bars([_, _, _, _, -0.8, _, _, 0, 0.5, _, _, -0.9]); // poi scende: non è un secondo build
    expect(steps[1].done(c())).toBe(false);
    p.automation.master = bars([_, _, _, _, -0.8, _, _, 0, _, _, _, _, -0.8, _, _, 0]); // copiato alla 13
    expect(steps[1].done(c())).toBe(true);
    expect(steps[2].done(c())).toBe(false); // solo punti sul primo battito delle battute
    p.automation.master = Array(64).fill(null);
    p.automation.master[16] = -0.8;
    p.automation.master[31] = -1; // battuta 8, battito 4
    expect(steps[2].done(c())).toBe(true);
    // la pompa sul volume (Forma → Pompa su due battute): almeno due buche
    const pompa = steps.splice(3, 1)[0];
    expect(pompa.done(c())).toBe(false);
    p.volAuto = { chords: [0.24, 0.8, 0.24, 0.8, null, null, null, null] }; // una battuta sola: una buca
    expect(pompa.done(c())).toBe(false);
    p.volAuto = { chords: [0.24, 0.8, 0.24, 0.8, 0.24, 0.8, 0.24, 0.8] };
    expect(pompa.done(c())).toBe(true);
    p.sendAuto = { "lead.dly": [null, null, null, null, null, null, 0.7, 0] }; // scende: non è una coda che sale
    expect(steps[3].done(c())).toBe(false);
    p.sendAuto["lead.dly"] = [null, null, null, null, null, null, 0, 0.7];
    expect(steps[3].done(c())).toBe(true);
    p.inserts.chords[0] = { type: "autofilter", on: true, params: { cutoff: 1500, resonance: 4, rate: 0.5, depth: 0 } };
    expect(steps[4].done(c())).toBe(true);
    p.plugAuto = { "chords:0:autofilter:cutoff": [0.1, null, null, null, null, null, null, 0.9] };
    expect(steps[5].done(c())).toBe(true);
    expect(steps[6].done(c({ playing: true }))).toBe(false); // in Pattern le automazioni non suonano
    expect(steps[6].done(c({ playing: true, songMode: true }))).toBe(true);
  });
});

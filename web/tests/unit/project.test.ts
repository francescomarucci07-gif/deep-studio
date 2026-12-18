// Il formato del progetto: i progetti di prima si aprono uguali, e ogni campo strano torna a un valore sicuro.
import { describe, expect, it } from "vitest";
import { defaultSlot } from "@/lib/daw/plugins";
import {
  autoShape,
  AUTO_SHAPES,
  curveShape,
  normCurves,
  clearAuto,
  copyAuto,
  pasteAuto,
  autoPos,
  laneValue,
  dropStalePlugAuto,
  fromUnit,
  parsePlugKey,
  plugAutomated,
  swapPlugAuto,
  toUnit,
  CLIP_MAX_FADE,
  CLIP_MAX_SHIFT,
  clipEnvelope,
  clipFades,
  normClips,
  barOf,
  busTargets,
  isEmptyPattern,
  BUS_UNITY,
  maxLen,
  normalize,
  noteLen,
  patBars,
  resizeSong,
  setNoteLen,
  setPatternBars,
  setSend,
  sendValue,
  parseSendKey,
  setVel,
  starterProject,
  STEPS,
  VEL_DEFAULT,
  velOf,
  AUDIO_TRACKS,
  clipEndBar,
  clipSeconds,
  describe as describeProject,
  songLength,
  type Clip,
} from "@/lib/daw/project";

describe("normalize", () => {
  it("un progetto vuoto diventa il groove di partenza", () => {
    const p = normalize({});
    expect(p.bpm).toBe(122);
    expect(p.patterns.A.drums.kick.filter(Boolean)).toHaveLength(4);
  });

  it("un progetto della versione 1 (una battuta) diventa il pattern A", () => {
    const p = normalize({ drums: { kick: [true, false, false, false, true] }, bass: [33] });
    expect(p.version).toBe(2);
    expect(p.patterns.A.drums.kick.slice(0, 5)).toEqual([true, false, false, false, true]);
    expect(p.patterns.A.bass[0]).toBe(33);
  });

  it("i progetti di prima: tutto al master, bus nascosti, niente lunghezze né velocity", () => {
    const p = normalize({ version: 2, bpm: 128, mixer: { kick: { volume: 0.9 } } });
    expect(p.mixer.kick.out).toBe("master");
    expect(Object.values(p.buses).some((b) => b.shown)).toBe(false);
    expect(p.patterns.A.len).toBeUndefined();
    expect(p.patterns.A.vel).toBeUndefined();
    expect(patBars(p.patterns.A)).toBe(1);
  });

  it("valori fuori scala tornano dentro", () => {
    const p = normalize({ version: 2, bpm: 999, swing: -3, volAuto: { lead: [2, -1, null] }, automation: { master: [5] } });
    expect(p.bpm).toBe(200);
    expect(p.swing).toBe(0);
    expect(p.volAuto?.lead?.slice(0, 5)).toEqual([1, null, null, null, 0]); // progetto di prima: un punto per battuta
    expect(p.automation.master?.[0]).toBe(1);
  });

  it("i progetti nuovi mandano la batteria nel bus Drums", () => {
    const p = starterProject();
    expect(p.mixer.kick.out).toBe("bus1");
    expect(p.buses.bus1).toMatchObject({ name: "Drums", shown: true, volume: BUS_UNITY });
    expect(p.mixer.bass.out).toBe("master");
  });
});

describe("lunghezza delle note", () => {
  it("una nota lunga si ferma prima della nota dopo e a fine battuta", () => {
    const p = normalize({ version: 2, patterns: { A: { bass: [36, null, null, null, 38], len: { b0: 8, b4: 99 } } } });
    expect(noteLen(p.patterns.A, "bass", 0, 36)).toBe(4);
    expect(noteLen(p.patterns.A, "bass", 4, 38)).toBe(STEPS - 4);
  });

  it("le chiavi senza nota spariscono; 1 step = nessuna chiave", () => {
    const p = normalize({ version: 2, patterns: { A: { lead: [[72]], len: { "l0:72": 3, "l5:60": 4 } } } });
    expect(p.patterns.A.len).toEqual({ "l0:72": 3 });
    setNoteLen(p.patterns.A, "lead", 0, 72, 1);
    expect(p.patterns.A.len).toBeUndefined();
    expect(maxLen(p.patterns.A, "lead", 0, 72)).toBe(STEPS);
  });
});

describe("velocity", () => {
  it("0.8 è il normale e non si salva; 1 è l'accento", () => {
    const p = starterProject();
    const A = p.patterns.A;
    setVel(A, "kick0", 1);
    setVel(A, "kick4", VEL_DEFAULT);
    expect(A.vel).toEqual({ kick0: 1 });
    expect(velOf(A, "kick4")).toBe(VEL_DEFAULT);
  });

  it("normalize tiene solo la velocity dove c'è un colpo", () => {
    const p = normalize({ version: 2, patterns: { A: { drums: { hat: [false, false, true] }, vel: { hat2: 0.5, hat3: 0.5, x9: 1 } } } });
    expect(p.patterns.A.vel).toEqual({ hat2: 0.5 });
  });
});

describe("pattern lunghi", () => {
  it("allungare copia le battute (con lunghezze e velocity), accorciare le toglie", () => {
    const p = normalize({ version: 2, patterns: { A: { drums: { kick: [true] }, lead: [[], [], [72]], len: { "l2:72": 3 }, vel: { kick0: 1 } } } });
    const A = p.patterns.A;
    setPatternBars(A, 2);
    expect(A.drums.kick).toHaveLength(32);
    expect(A.drums.kick[16]).toBe(true);
    expect(A.len).toEqual({ "l2:72": 3, "l18:72": 3 });
    expect(A.vel).toEqual({ kick0: 1, kick16: 1 });
    setPatternBars(A, 1);
    expect(A.drums.kick).toHaveLength(16);
    expect(A.bars).toBeUndefined();
  });

  it("nella canzone le caselle di fila suonano le battute del pattern", () => {
    const p = normalize({ version: 2, patterns: { A: { bars: 2 } }, song: ["A", "A", "A", "B", "A", "A"] });
    expect(p.song.slice(0, 6).map((_, b) => barOf(p, p.song, b))).toEqual([0, 1, 0, 0, 0, 1]);
  });

  it("si salva e si riapre uguale", () => {
    const p = normalize({ version: 2, patterns: { A: { bars: 4 } } });
    const again = normalize(JSON.parse(JSON.stringify(p)));
    expect(patBars(again.patterns.A)).toBe(4);
    expect(again.patterns.A.chords).toHaveLength(16);
  });
});

describe("automazioni per battito (16 dic)", () => {
  it("un progetto di prima suona uguale: il punto della battuta va sul suo primo battito", () => {
    const old = normalize({ version: 2, automation: { master: [-0.8, null, null, 0] } });
    expect(old.autoRes).toBe(4);
    expect(old.automation.master?.slice(0, 13)).toEqual([-0.8, ...Array(11).fill(null), 0]);
    for (const at of [0, 0.5, 1, 2.25, 3, 5]) expect(laneValue(old.automation.master, at, 0)).toBeCloseTo(-0.8 + (0.8 * Math.min(at, 3)) / 3);
    // salvato e riaperto non si converte una seconda volta
    const again = normalize(JSON.parse(JSON.stringify(old)));
    expect(again.automation.master).toEqual(old.automation.master);
  });
  it("tra due battiti il valore scorre; prima del primo punto vale la manopola", () => {
    const p = normalize(starterProject());
    p.automation.master = Array(p.song.length * 4).fill(null);
    p.automation.master[5] = 0.4; // battuta 2, battito 2
    p.automation.master[6] = 0; // battuta 2, battito 3
    expect(laneValue(p.automation.master, 1, -0.2)).toBe(-0.2);
    expect(laneValue(p.automation.master, 1.25, -0.2)).toBe(0.4);
    expect(laneValue(p.automation.master, 1.375, -0.2)).toBeCloseTo(0.2);
    expect(autoPos(5)).toBe("2.2");
    expect(autoPos(4)).toBe("2");
  });
});

describe("copia delle automazioni nella Song (18 dic)", () => {
  it("copia le corsie con punti nel tratto, incolla al posto dei punti di arrivo, svuota e toglie le corsie vuote", () => {
    const p = normalize(starterProject());
    p.inserts.lead[0] = defaultSlot("delay");
    p.automation.master = Array(64).fill(null);
    p.automation.master[16] = -0.8; // battuta 5
    p.automation.master[31] = 0; // battuta 8, battito 4
    p.volAuto = { lead: Array(64).fill(null) };
    p.volAuto.lead![0] = 0.5; // battuta 1: fuori dal tratto, non si copia
    p.plugAuto = { "lead:0:delay:mix": Array(64).fill(null) };
    p.plugAuto["lead:0:delay:mix"]![20] = 1;
    const clip = copyAuto(p, 4, 7);
    expect(Object.keys(clip).sort()).toEqual(["automation", "plugAuto"]);
    expect(clip.automation?.master).toHaveLength(16);
    expect(clip.automation?.master?.[0]).toBe(-0.8);
    expect(clip.automation?.master?.[15]).toBe(0);
    // un punto dove arriva la copia viene sostituito (anche dai vuoti della copia)
    p.automation.master[50] = 0.7; // battuta 13, battito 3
    pasteAuto(p, 12, clip);
    expect(p.automation.master[48]).toBe(-0.8);
    expect(p.automation.master[50]).toBeNull();
    expect(p.automation.master[63]).toBe(0);
    expect(p.plugAuto["lead:0:delay:mix"]![52]).toBe(1);
    // il plugin tolto dallo slot: la sua corsia non si incolla
    p.inserts.lead[0] = null;
    delete p.plugAuto;
    pasteAuto(p, 0, clip);
    expect(p.plugAuto).toBeUndefined();
    // svuotare: via i punti del tratto, la corsia del volume ormai vuota sparisce
    clearAuto(p, 0, 15);
    expect(p.automation.master).toBeUndefined();
    expect(p.volAuto?.lead).toBeUndefined();
  });
});

describe("forme pronte delle automazioni (18 dic)", () => {
  it("build e discesa: due punti agli estremi con la curva giusta; ogni forma resta tra basso e alto", () => {
    const b = autoShape("build", 16, -0.85, 0);
    expect(b.v[0]).toBe(-0.85);
    expect(b.v[15]).toBe(0);
    expect(b.v.filter((x) => x !== null)).toHaveLength(2);
    expect(b.c).toEqual({ 0: 0.6 });
    // lenta, poi sale di colpo: a metà è ancora sotto la linea retta
    expect(laneValue(b.v, 2, 0, b.c)).toBeLessThan(-0.85 / 2);
    expect(autoShape("discesa", 16, -0.85, 0).c).toEqual({ 0: -0.6 });
    for (const { id } of AUTO_SHAPES)
      for (const n of [1, 2, 4, 32]) {
        const { v, c } = autoShape(id, n, 0, 0.8);
        expect(v).toHaveLength(n);
        expect(v.every((x) => x === null || (x >= 0 && x <= 0.8))).toBe(true);
        expect(Object.keys(c).every((k) => Number(k) < n - 1 && v[Number(k)] !== null)).toBe(true); // una curva solo dove parte un tratto
      }
  });
  it("pompa ogni due battiti, onda su e giù, taglio sull'ultimo battito", () => {
    const p = autoShape("pompa", 8, 0, 1);
    expect(p.v).toEqual([0.3, 1, 0.3, 1, 0.3, 1, 0.3, 1]);
    const o = autoShape("onda", 9, 0, 1);
    expect([o.v[0], o.v[4], o.v[8]]).toEqual([0, 1, 0]);
    const t = autoShape("taglio", 8, -0.85, 0);
    expect([t.v[0], t.v[6], t.v[7]]).toEqual([0, 0, -0.85]);
    expect(t.c).toEqual({ 6: 1 });
    expect(laneValue(t.v, 1.6, 0, t.c)).toBeGreaterThan(-0.1); // fino quasi all'ultimo battito resta aperto
    expect(autoShape("taglio", 1, -0.85, 0).v).toEqual([0]);
  });
});

describe("curve tra i punti (18 dic)", () => {
  it("0 = dritto; + resta basso e sale alla fine; - sale subito; gli estremi non cambiano", () => {
    expect(curveShape(0.5, 0)).toBe(0.5);
    expect(curveShape(0.5, 0.8)).toBeLessThan(0.2);
    expect(curveShape(0.5, -0.8)).toBeGreaterThan(0.8);
    for (const k of [-1, -0.3, 0.4, 1]) {
      expect(curveShape(0, k)).toBe(0);
      expect(curveShape(1, k)).toBe(1);
    }
  });
  it("laneValue segue la curva del tratto; normalize tiene solo le curve con un tratto e le salva arrotondate", () => {
    const p = normalize(starterProject());
    p.automation.master = Array(64).fill(null);
    p.automation.master[16] = -0.8;
    p.automation.master[32] = 0;
    const raw = { ...p, curves: { "automation|master": { 16: 0.666, 32: 1, 3: 1 }, "automation|lead": { 0: 1 }, "nessuno|x": { 0: 1 } } };
    const q = normalize(JSON.parse(JSON.stringify(raw)));
    expect(q.curves).toEqual({ "automation|master": { 16: 0.67 } }); // 32 non ha un punto dopo, 3 non è un punto
    expect(laneValue(q.automation.master, 6, 0)).toBeCloseTo(-0.4); // dritto: a metà del tratto è a metà
    expect(laneValue(q.automation.master, 6, 0, q.curves?.["automation|master"])).toBeLessThan(-0.6); // curvo: ancora quasi chiuso
    expect(laneValue(q.automation.master, 8, 0, q.curves?.["automation|master"])).toBe(0); // e arriva comunque al punto
    // togliere il punto d'arrivo toglie la curva
    q.automation.master![32] = null;
    normCurves(q.curves, q);
    expect(q.curves).toBeUndefined();
  });
  it("copia e incolla nella Song portano la curva", () => {
    const p = normalize(starterProject());
    p.automation.master = Array(64).fill(null);
    p.automation.master[16] = -0.8;
    p.automation.master[31] = 0;
    p.curves = { "automation|master": { 16: 0.7 } };
    pasteAuto(p, 12, copyAuto(p, 4, 7));
    expect(p.curves?.["automation|master"]).toEqual({ 16: 0.7, 48: 0.7 });
    clearAuto(p, 4, 7);
    expect(p.curves?.["automation|master"]).toEqual({ 48: 0.7 });
  });
});

describe("canzone", () => {
  it("allungare la canzone allunga anche le corsie di automazione", () => {
    const p = normalize({ version: 2, automation: { master: [0.5] }, volAuto: { lead: [0, null, 0.8] } });
    resizeSong(p, 32);
    expect(p.song).toHaveLength(32);
    expect(p.automation.master).toHaveLength(32 * 4); // un punto per battito
    expect(p.volAuto?.lead).toHaveLength(32 * 4);
  });
});

describe("tom e shaker nei progetti di prima", () => {
  it("righe vuote e routing come il kick", () => {
    const p = normalize({ version: 2, patterns: { A: { drums: { kick: [true] } } }, mixer: { kick: { volume: 0.9, out: "bus1" } } });
    expect(p.patterns.A.drums.tom).toHaveLength(16);
    expect(p.patterns.A.drums.shaker.some(Boolean)).toBe(false);
    expect(p.mixer.tom.out).toBe("bus1");
    expect(p.mixer.shaker.out).toBe("bus1");
  });
  it("senza routing restano sul master, come gli altri canali", () => {
    const p = normalize({ version: 2, patterns: {} , bpm: 124 });
    expect(p.mixer.tom.out).toBe("master");
  });
});

describe("Lead 2", () => {
  it("i progetti di prima hanno il Lead 2 vuoto, con suono pluck e canale al master", () => {
    const p = normalize({ version: 2, patterns: { A: { lead: [[72]] } } });
    expect(p.patterns.A.lead2.every((n) => n.length === 0)).toBe(true);
    expect(p.lead2Sound.wave).toBe("pluck");
    expect(p.mixer.lead2.out).toBe("master");
  });
  it("lunghezze e velocity del Lead 2 non si mescolano con quelle del Lead", () => {
    const p = normalize({
      version: 2,
      patterns: { A: { lead: [[72]], lead2: [[72]], len: { "l0:72": 2, "m0:72": 6 }, vel: { l0: 0.5, m0: 1, m3: 1 } } },
    });
    const a = p.patterns.A;
    expect(noteLen(a, "lead", 0, 72)).toBe(2);
    expect(noteLen(a, "lead2", 0, 72)).toBe(6);
    expect(a.vel).toEqual({ l0: 0.5, m0: 1 }); // m3: lì il Lead 2 non suona
  });
  it("il pattern con solo il Lead 2 non è vuoto, e si allunga a 2 battute", () => {
    const p = normalize({ version: 2, patterns: { B: { lead2: [[], [76]] } } });
    expect(isEmptyPattern(p.patterns.B)).toBe(false);
    setPatternBars(p.patterns.B, 2);
    expect(p.patterns.B.lead2[17]).toEqual([76]);
  });
});

describe("send verso i bus", () => {
  it("normalize tiene solo bus veri e valori tra 0 e 1; il bus che riceve un send si vede", () => {
    const p = normalize({ version: 2, mixer: { clap: { volume: 0.6, out: "bus1", sends: { bus3: 0.4, bus9: 1, bus2: 0, bus4: 7 } } } });
    expect(p.mixer.clap.sends).toEqual({ bus3: 0.4, bus4: 1 });
    expect(p.buses.bus3.shown).toBe(true);
    expect(p.mixer.kick.sends).toBeUndefined();
  });
  it("setSend scrive e toglie", () => {
    const c = { volume: 1, muted: false, out: "master" as const };
    setSend(c, "bus2", 0.333);
    expect(c).toMatchObject({ sends: { bus2: 0.33 } });
    setSend(c, "bus2", 0);
    expect(c).not.toHaveProperty("sends");
  });
});

describe("bus dentro bus", () => {
  it("un giro chiuso torna al master; il bus di arrivo si vede", () => {
    const shown = { shown: true };
    const p = normalize({
      version: 2,
      buses: { bus1: { ...shown, out: "bus2" }, bus2: { ...shown, out: "bus1" }, bus3: { ...shown, out: "bus4" }, bus4: { shown: false } },
    });
    // bus1 → bus2 → bus1: il primo che chiude il giro torna al master
    expect([p.buses.bus1.out, p.buses.bus2.out].filter(Boolean)).toHaveLength(1);
    expect(p.buses.bus3.out).toBe("bus4");
    expect(p.buses.bus4.shown).toBe(true);
  });
  it("busTargets non offre i bus che riportano indietro", () => {
    const p = normalize({ version: 2, buses: { bus1: { shown: true, out: "bus2" }, bus2: { shown: true }, bus3: { shown: true } } });
    expect(busTargets(p, "bus2")).toEqual(["bus3"]); // non bus1: bus1 esce già in bus2
    expect(busTargets(p, "bus1")).toEqual(["bus2", "bus3"]);
    expect(busTargets(p, "bus3")).toEqual(["bus1", "bus2"]);
  });
  it("un bus nascosto non esce in un altro bus", () => {
    const p = normalize({ version: 2, buses: { bus2: { shown: false, out: "bus3" }, bus3: { shown: true } } });
    expect(p.buses.bus2.out).toBeUndefined();
  });
});

describe("esercizio (modalità lezione)", () => {
  it("la consegna resta nel progetto, ripulita e tagliata", async () => {
    const { describe: descrivi, ESERCIZIO_CONSEGNA_MAX } = await import("@/lib/daw/project");
    const p = normalize({ ...starterProject(), esercizio: { titolo: "  Bassline  ", consegna: "x".repeat(5000) } });
    expect(p.esercizio?.titolo).toBe("Bassline");
    expect(p.esercizio?.consegna).toHaveLength(ESERCIZIO_CONSEGNA_MAX);
    // il coach la legge
    expect(descrivi(p, "Prova", "A")).toContain('ESERCIZIO dell\'insegnante: "Bassline"');
  });

  it("senza esercizio (o vuoto) il campo non c'è e il coach non ne parla", async () => {
    const { describe: descrivi } = await import("@/lib/daw/project");
    expect(normalize(starterProject()).esercizio).toBeUndefined();
    expect(normalize({ ...starterProject(), esercizio: { titolo: " ", consegna: 3 } }).esercizio).toBeUndefined();
    expect(descrivi(normalize(starterProject()), "Prova", "A")).not.toContain("ESERCIZIO");
  });
});

describe("canali Sample", () => {
  const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";
  it("normalize tiene i sample validi, ripulisce taglio e tono, scarta percorsi strani", () => {
    const p = normalize({
      ...starterProject(),
      samples: {
        smp1: { id: "x", path: PATH, nome: " Vox ", durata: 2, start: 3, end: 1.5, pitch: 40 },
        smp2: { id: "y", path: "../altro/file.wav", nome: "furbo", durata: 1, start: 0, end: 0, pitch: 0 },
      },
      patterns: { ...starterProject().patterns, A: { ...starterProject().patterns.A, smp: { smp1: [true, false, true], smp3: [false] } } },
    });
    expect(p.samples).toEqual({ smp1: { id: "x", path: PATH, nome: "Vox", durata: 2, start: 2, end: 0, pitch: 12 } });
    expect(p.patterns.A.smp?.smp1?.slice(0, 4)).toEqual([true, false, true, false]);
    expect(p.patterns.A.smp?.smp1).toHaveLength(16);
    expect(p.patterns.A.smp?.smp3).toBeUndefined(); // riga senza colpi: non si salva
    expect(p.mixer.smp1.volume).toBeGreaterThan(0);
  });

  it("un pattern con soli colpi di sample non è vuoto; allungarlo a 2 battute copia anche i sample", async () => {
    const { isEmptyPattern, emptyPattern, setPatternBars } = await import("@/lib/daw/project");
    const pat = emptyPattern();
    expect(isEmptyPattern(pat)).toBe(true);
    pat.smp = { smp2: Array.from({ length: 16 }, (_, i) => i === 3) };
    expect(isEmptyPattern(pat)).toBe(false);
    setPatternBars(pat, 2);
    expect(pat.smp.smp2!.map((x, i) => (x ? i : -1)).filter((i) => i >= 0)).toEqual([3, 19]);
  });

  it("il coach vede i canali Sample e le loro righe", async () => {
    const { describe: descrivi } = await import("@/lib/daw/project");
    const p = normalize({
      ...starterProject(),
      samples: { smp1: { id: "x", path: PATH, nome: "Vox", durata: 2, start: 0, end: 0, pitch: -3 } },
      patterns: { ...starterProject().patterns, A: { ...starterProject().patterns.A, smp: { smp1: [false, false, true] } } },
    });
    const d = descrivi(p, "Prova", "A");
    expect(d).toContain('smp1 = "Vox" (2.0 s, suona da 0.00 a 2.00 s, tono -3)');
    expect(d).toContain("smp1      ..x.............");
  });
});

describe("adatta al tempo (sample)", () => {
  const s = { id: "x", path: "p", nome: "Vox", durata: 3, start: 0.5, end: 2.5, pitch: 0 }; // pezzo di 2 s
  it("senza adattare: la durata naturale; il tono cambia la velocità", async () => {
    const { samplePlayback } = await import("@/lib/daw/project");
    expect(samplePlayback(s, 120)).toEqual({ rate: 1, stretch: 1, seconds: 2 });
    expect(samplePlayback({ ...s, pitch: 12 }, 120).seconds).toBeCloseTo(1);
  });
  it("resample a 2 battiti a 120 BPM (1 s): legge il doppio più veloce; stretch: allunga a metà e legge normale", async () => {
    const { samplePlayback } = await import("@/lib/daw/project");
    expect(samplePlayback({ ...s, fit: 2 }, 120)).toEqual({ rate: 2, stretch: 1, seconds: 1 });
    expect(samplePlayback({ ...s, fit: 2, mode: "stretch" }, 120)).toEqual({ rate: 1, stretch: 0.5, seconds: 1 });
    // stretch con tono +12: il pezzo si allunga a 2 s e si legge al doppio, sempre 1 s in tutto
    const t = samplePlayback({ ...s, fit: 2, mode: "stretch", pitch: 12 }, 120);
    expect(t.rate).toBeCloseTo(2);
    expect(t.stretch).toBeCloseTo(1);
    expect(t.seconds).toBeCloseTo(1);
  });
  it("normalize tiene solo fit della lista e la modalità stretch", () => {
    const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";
    const p = normalize({ ...starterProject(), samples: { smp1: { ...s, path: PATH, fit: 4, mode: "stretch" }, smp2: { ...s, id: "y", path: PATH, fit: 3, mode: "strano" } } });
    expect(p.samples?.smp1).toMatchObject({ fit: 4, mode: "stretch" });
    expect(p.samples?.smp2?.fit).toBeUndefined();
    expect(p.samples?.smp2?.mode).toBeUndefined();
  });
});

describe("sample nei link (pub)", () => {
  it("tiene solo copie pubbliche nella forma <codice>/smpN.wav", () => {
    const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";
    const base = { id: "x", path: PATH, nome: "Vox", durata: 1, start: 0, end: 0, pitch: 0 };
    const p = normalize({ ...starterProject(), samples: { smp1: { ...base, pub: "AbC123_xyz-ABCDEFGHIJ12/smp1.wav" }, smp2: { ...base, pub: "../../altro.wav" } } });
    expect(p.samples?.smp1?.pub).toBe("AbC123_xyz-ABCDEFGHIJ12/smp1.wav");
    expect(p.samples?.smp2?.pub).toBeUndefined();
  });
});

describe("clip audio della Song", () => {
  const PATH = "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav";
  const clip = { id: "c1", track: "aud1", bar: 20, sample: "s1", path: PATH, nome: "Strofa", durata: 9, start: 1, end: 0, gain: 1 };

  it("normalize tiene le clip buone e scarta quelle strane", () => {
    const p = normalize({ ...starterProject(), clips: [clip, { ...clip, path: "../altro.wav" }, { ...clip, id: "c1", track: "aud9" }, { ...clip, id: "c1", gain: 9, bar: 999 }] });
    expect(p.clips).toHaveLength(2);
    expect(p.clips![0]).toMatchObject({ id: "c1", track: "aud1", bar: 15, start: 1, end: 0 }); // la fila è di 16 battute
    expect(p.clips![1].id).not.toBe("c1"); // id doppio: ne riceve uno nuovo
    expect(p.clips![1].gain).toBe(1.5);
    expect(normalize({ ...starterProject(), clips: "x" }).clips).toBeUndefined();
  });

  it("una clip allunga la canzone fino a dove finisce", () => {
    const p = normalize(starterProject());
    expect(songLength(p)).toBe(4);
    // 8 s a 120 BPM = 4 battute da 2 s: dalla 11 (indice 10) alla 14
    p.bpm = 120;
    p.clips = [{ ...clip, track: "aud1", bar: 10, start: 1, durata: 9 } as Clip];
    expect(clipSeconds(p.clips[0])).toBe(8);
    expect(clipEndBar(p.clips[0], 120)).toBe(14);
    expect(songLength(p)).toBe(14);
    // un pezzo appena più lungo occupa una battuta in più
    p.clips[0].end = 9.5;
    expect(clipEndBar({ ...p.clips[0], durata: 10, end: 9.5 }, 120)).toBe(15);
  });

  it("le tracce audio hanno il loro canale nel mixer", () => {
    const p = normalize(starterProject());
    for (const t of AUDIO_TRACKS) {
      expect(p.mixer[t]).toMatchObject({ muted: false, out: "master" });
      expect(p.fx[t]).toBeDefined();
      expect(p.inserts[t]).toHaveLength(8);
    }
    expect(describeProject(normalize({ ...p, clips: [clip] }), "Prova", "A")).toContain('"Strofa" su aud1');
  });
});

describe("automazioni dei send", () => {
  it("normalize tiene solo chiavi valide, nei limiti, e resizeSong le allunga o le accorcia", () => {
    const p = normalize({ ...starterProject(), sendAuto: { "lead.dly": [0, 2, null], "clap.rev": [null], "kick.eco": [1], "nessuno.rev": [1] } });
    expect(p.sendAuto).toEqual({ "lead.dly": [0, 1, ...Array(p.song.length * 4 - 2).fill(null)] });
    resizeSong(p, 32);
    expect(p.sendAuto?.["lead.dly"]).toHaveLength(32 * 4);
    const q = normalize({ ...starterProject(), sendAuto: { "lead.dly": [null] } });
    expect("sendAuto" in q).toBe(false);
  });
  it("il valore di partenza è la manopola", () => {
    const p = normalize(starterProject());
    p.fx.lead.delay = 0.3;
    setSend(p.mixer.clap, "bus1", 0.4);
    expect(sendValue(p, "lead", "dly")).toBe(0.3);
    expect(sendValue(p, "clap", "bus1")).toBe(0.4);
    expect(parseSendKey("clap.bus1")).toEqual({ ch: "clap", kind: "bus1" });
    expect(parseSendKey("master.rev")).toBeNull();
  });
});

describe("automazioni dei plugin", () => {
  const withPlugins = () => {
    const p = normalize(starterProject());
    p.inserts.lead[0] = defaultSlot("delay");
    p.inserts.lead[1] = defaultSlot("chorus");
    return p;
  };
  it("normalize tiene solo le manopole che si automatizzano e solo se nello slot c'è quel plugin", () => {
    const p = normalize({
      ...withPlugins(),
      plugAuto: { "lead:0:delay:mix": [0, 2], "lead:0:delay:time": [1], "lead:1:delay:mix": [1], "lead:9:delay:mix": [1], "xx:0:delay:mix": [1] },
    });
    expect(Object.keys(p.plugAuto ?? {})).toEqual(["lead:0:delay:mix"]);
    expect(p.plugAuto?.["lead:0:delay:mix"]?.slice(0, 2)).toEqual([0, 1]);
    expect(parsePlugKey("lead:0:delay:time")).toBeNull();
    const q = parsePlugKey("lead:1:chorus:depth")!;
    expect(fromUnit(q.param, toUnit(q.param, 0.3))).toBeCloseTo(0.3);
  });
  it("spostare uno slot porta con sé le corsie, cambiare plugin le toglie", () => {
    const p = withPlugins();
    p.plugAuto = { "lead:0:delay:mix": [1], "lead:1:chorus:depth": [0] };
    [p.inserts.lead[0], p.inserts.lead[1]] = [p.inserts.lead[1], p.inserts.lead[0]];
    swapPlugAuto(p, "lead", 0, 1);
    expect(Object.keys(p.plugAuto).sort()).toEqual(["lead:0:chorus:depth", "lead:1:delay:mix"]);
    expect(plugAutomated(p, "lead", 1)).toBe(true);
    p.inserts.lead[1] = defaultSlot("reverb");
    dropStalePlugAuto(p);
    expect(Object.keys(p.plugAuto ?? {})).toEqual(["lead:0:chorus:depth"]);
    p.inserts.lead[0] = null;
    dropStalePlugAuto(p);
    expect("plugAuto" in p).toBe(false);
  });
});

describe("clip: a tempo e dissolvenze", () => {
  const base = { id: "c1", track: "aud1", bar: 0, sample: "s", path: "00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002.mp3", nome: "Voce", durata: 4, start: 0, end: 0, gain: 1 } as const;
  it("normClips tiene spostamento e fade nei limiti, e non salva gli zeri", () => {
    const [c] = normClips([{ ...base, shift: 0.0123, fadeIn: 0.5, fadeOut: 99 }], 16)!;
    expect(c.shift).toBe(0.012);
    expect(c.fadeIn).toBe(0.5);
    expect(c.fadeOut).toBe(CLIP_MAX_FADE);
    const [d] = normClips([{ ...base, shift: -3, fadeIn: 0 }], 16)!;
    expect(d.shift).toBe(-CLIP_MAX_SHIFT);
    expect("fadeIn" in d).toBe(false);
  });
  it("una clip intonata ricorda l'originale (solo se il percorso è valido) e la forza", () => {
    const orig = { sample: "s0", path: "00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000003.mp3", nome: "Voce" };
    const [c] = normClips([{ ...base, nome: "Voce · intonata", orig, tune: 150 }], 16)!;
    expect(c.orig).toEqual(orig);
    expect(c.tune).toBe(100);
    const [d] = normClips([{ ...base, orig: { ...orig, path: "../altro.mp3" }, tune: 80 }], 16)!;
    expect("orig" in d || "tune" in d).toBe(false);
    // tornata all'originale: si ricorda la copia intonata (solo se non è più intonata)
    const [e] = normClips([{ ...base, tuned: orig }], 16)!;
    expect(e.tuned).toEqual(orig);
    const [f] = normClips([{ ...base, orig, tuned: orig }], 16)!;
    expect("tuned" in f).toBe(false);
  });
  it("lo spostamento allunga la clip nelle battute", () => {
    // 120 BPM: una battuta = 2 s; 4 s = 2 battute, +0,5 s = 3
    expect(clipEndBar({ ...base }, 120)).toBe(2);
    expect(clipEndBar({ ...base, shift: 0.5 }, 120)).toBe(3);
  });
  it("l'inviluppo sale, resta e scende; i fade troppo lunghi si accorciano", () => {
    const c = { ...base, gain: 0.8, fadeIn: 1, fadeOut: 2 };
    expect(clipEnvelope(c, 0)).toBe(0);
    expect(clipEnvelope(c, 0.5)).toBeCloseTo(0.4);
    expect(clipEnvelope(c, 1.5)).toBeCloseTo(0.8);
    expect(clipEnvelope(c, 3)).toBeCloseTo(0.4);
    expect(clipEnvelope(c, 4)).toBe(0);
    const { fi, fo } = clipFades({ ...base, fadeIn: 4, fadeOut: 4 });
    expect(fi + fo).toBeCloseTo(4);
  });
});

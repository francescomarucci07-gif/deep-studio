// Gli strumenti con cui il coach scrive nello studio: quello che manda diventa un progetto valido.
import { describe, expect, it } from "vitest";
import { createStudioWriter } from "@/lib/daw/coach-tool";
import { describe as describeProject, laneValue, patBars, starterProject } from "@/lib/daw/project";

const base = { nome: "prova", kick: [1, 5, 9, 13], clap: [5, 13], hat: [], basso: [] };

describe("scrivi_pattern", () => {
  it("scrive note lunghe, velocity e pattern da 2 battute", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_pattern", {
      ...base,
      slot: "B",
      lunghezza_battute: 2,
      kick: [1, 17],
      basso: [{ step: 17, nota: 36, lunghezza: 8 }],
      velocity: [{ riga: "kick", step: 17, valore: 1 }],
    });
    const B = w.result().project.patterns.B;
    expect(patBars(B)).toBe(2);
    expect(B.drums.kick[16]).toBe(true);
    expect(B.len).toEqual({ b16: 8 });
    expect(B.vel).toEqual({ kick16: 1 });
    expect(describeProject(w.result().project, "t", "B")).toContain("Pattern B (2 battute");
  });

  it("regola il sidechain: quanto, durata e canali; quello che non dice resta", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_pattern", { ...base, slot: "A", sidechain_quanto: 0.95, sidechain_canali: ["bass", "chords", "lead", "kick", "boh"] });
    expect(w.result().project.sc).toEqual({ depth: 0.95, release: 2.5, to: ["bass", "chords", "lead"] }); // la batteria no
    w.run("scrivi_pattern", { ...base, slot: "A", sidechain_durata: 4 });
    expect(w.result().project.sc).toEqual({ depth: 0.95, release: 4, to: ["bass", "chords", "lead"] });
    expect(describeProject(w.result().project, "t", "A")).toContain("sidechain acceso (abbassa bass, chords, lead del 95%, risale in 4 step)");
    // di nuovo uguale a quello di base: non si salva
    w.run("scrivi_pattern", { ...base, slot: "A", sidechain_quanto: 0.8, sidechain_durata: 2.5, sidechain_canali: ["chords", "bass"] });
    expect(w.result().project.sc).toBeUndefined();
  });

  it("suoni_solo_qui dà il suono al pattern; senza, cambia il suono di base", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_pattern", { ...base, slot: "B", onda_lead: "bell", suoni_solo_qui: true });
    w.run("scrivi_pattern", { ...base, slot: "C", onda_lead: "pluck" });
    const p = w.result().project;
    expect(p.patterns.B.sounds?.lead?.wave).toBe("bell");
    expect(p.leadSound.wave).toBe("pluck");
  });

  it("riscrivendo un pattern il coach lascia i colpi dei canali Sample", () => {
    const start = starterProject();
    start.samples = { smp1: { id: "x", path: "00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.wav", nome: "Vox", durata: 1, start: 0, end: 0, pitch: 0 } };
    start.patterns.A.smp = { smp1: Array.from({ length: 16 }, (_, i) => i === 14) };
    const w = createStudioWriter(start, "A");
    w.run("scrivi_pattern", { ...base, slot: "A" });
    expect(w.result().project.patterns.A.smp?.smp1?.[14]).toBe(true);
  });
});

describe("scrivi_effetti", () => {
  it("routing nei bus, plugin sul bus e automazione del volume", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      nome: "mix",
      bus: [{ bus: "bus2", nome: "Synth", canali: ["chords", "lead"] }],
      plugin: [{ bersaglio: "bus2", slot: 1, tipo: "reverb" }],
      automazioni: [{ parametro: "volume", bersaglio: "lead", punti: [{ battuta: 1, valore: 0 }, { battuta: 4, valore: 0.6 }] }],
    });
    const p = w.result().project;
    expect(p.mixer.lead.out).toBe("bus2");
    expect(p.buses.bus2).toMatchObject({ name: "Synth", shown: true });
    expect(p.inserts.bus2[0]?.type).toBe("reverb");
    // un punto per battito: battuta 4 = indice 12
    expect(p.volAuto?.lead?.filter((v, i) => i % 4 === 0).slice(0, 4)).toEqual([0, null, null, 0.6]);
    expect(p.volAuto?.lead).toHaveLength(p.song.length * 4);
  });

  it("automazioni dei send: delay del lead e send al bus; un send sbagliato non passa", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      nome: "coda",
      automazioni: [
        { parametro: "send", send: "delay", bersaglio: "lead", punti: [{ battuta: 7, valore: 0 }, { battuta: 8, valore: 0.8 }, { battuta: 9, valore: 0 }] },
        { parametro: "send", send: "bus1", bersaglio: "clap", punti: [{ battuta: 1, valore: 0.5 }] },
        { parametro: "send", send: "eco", bersaglio: "lead", punti: [{ battuta: 1, valore: 1 }] },
        { parametro: "send", send: "delay", bersaglio: "master", punti: [{ battuta: 1, valore: 1 }] },
      ],
    });
    const p = w.result().project;
    expect(Object.keys(p.sendAuto ?? {}).sort()).toEqual(["clap.bus1", "lead.dly"]);
    expect([24, 28, 32].map((i) => p.sendAuto?.["lead.dly"]?.[i])).toEqual([0, 0.8, 0]);
    expect(describeProject(p, "t", "A")).toContain("lead.dly: 7=0.00 8=0.80 9=0.00");
  });

  it("automazioni dei plugin: il plugin messo nella stessa chiamata; manopole fisse e slot vuoti non passano", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      plugin: [{ bersaglio: "chords", slot: 2, tipo: "reverb", manopole: { mix: 0.2 } }],
      automazioni: [
        { parametro: "plugin", bersaglio: "chords", slot: 2, manopola: "mix", punti: [{ battuta: 1, valore: 0 }, { battuta: 4, valore: 1 }] },
        { parametro: "plugin", bersaglio: "chords", slot: 2, manopola: "size", punti: [{ battuta: 1, valore: 1 }] },
        { parametro: "plugin", bersaglio: "chords", slot: 5, manopola: "mix", punti: [{ battuta: 1, valore: 1 }] },
        { parametro: "plugin", bersaglio: "chords", slot: 2, manopola: "nessuna", punti: [{ battuta: 1, valore: 1 }] },
      ],
    });
    const p = w.result().project;
    expect(Object.keys(p.plugAuto ?? {})).toEqual(["chords:1:reverb:mix"]);
    expect([0, 4, 8, 12].map((i) => p.plugAuto?.["chords:1:reverb:mix"]?.[i])).toEqual([0, null, null, 1]);
    expect(describeProject(p, "t", "A")).toContain("chords:1:reverb:mix: 1=0% 4=100%");
  });
});

describe("automazioni per battito", () => {
  it("il campo battito mette il punto dentro la battuta; senza battito = il primo", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      automazioni: [
        { bersaglio: "master", punti: [{ battuta: 8, valore: -0.8 }, { battuta: 8, battito: 4, valore: 0 }, { battuta: 9, battito: 7, valore: 1 }] },
      ],
    });
    const lane = w.result().project.automation.master!;
    expect(lane[28]).toBe(-0.8);
    expect(lane[31]).toBe(0);
    expect(lane.filter((v) => v !== null)).toHaveLength(2); // battito 7 non esiste
    expect(laneValue(lane, 7.5, 0)).toBeCloseTo(-0.8 + (0.8 * 2) / 3);
    expect(describeProject(w.result().project, "t", "A")).toContain("master: 8=-0.80 8.4=0.00");
  });
});

describe("curve del coach", () => {
  it("il campo curva dà la forma al tratto; riscrivere la corsia toglie le curve di prima", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      automazioni: [{ bersaglio: "master", punti: [{ battuta: 5, valore: -0.8, curva: 0.7 }, { battuta: 9, valore: 0 }] }],
    });
    const p = w.result().project;
    expect(p.curves).toEqual({ "automation|master": { 16: 0.7 } });
    expect(describeProject(p, "t", "A")).toContain("master: 5=-0.80~+0.7 9=0.00");
    w.run("scrivi_effetti", { automazioni: [{ bersaglio: "master", punti: [{ battuta: 5, valore: -0.8 }, { battuta: 9, valore: 0 }] }] });
    expect(w.result().project.curves).toBeUndefined();
  });
});

describe("forme del coach (18 dic)", () => {
  it("una forma build sulle battute 5–8 del filtro, insieme a un punto; pompa del volume con basso e alto; le forme allungano la canzone", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", {
      automazioni: [
        { bersaglio: "master", punti: [{ battuta: 9, valore: 0.3 }], forme: [{ forma: "build", da: 5, a: 8 }] },
        { parametro: "volume", bersaglio: "bass", forme: [{ forma: "pompa", da: 2, a: 2, basso: 0.4, alto: 0.8 }] },
        { bersaglio: "chords", forme: [{ forma: "onda", da: 17, a: 20 }] },
      ],
    });
    const p = w.result().project;
    const m = p.automation.master!;
    expect(m[16]).toBe(-0.84); // battuta 5, primo battito
    expect(m[31]).toBe(0); // ultimo battito della battuta 8
    expect(m[32]).toBe(0.3); // il punto della battuta 9 resta
    expect(m.filter((x) => x !== null)).toHaveLength(3);
    expect(p.curves?.["automation|master"]).toEqual({ 16: 0.6 });
    expect(p.volAuto?.bass?.slice(4, 8)).toEqual([0.52, 0.8, 0.52, 0.8]); // 0.8 - 0.4 × 0.7
    expect(p.song.length).toBeGreaterThanOrEqual(20);
    expect(p.automation.chords?.[16 * 4]).toBe(-0.84);
    // senza punti né forme la corsia sparisce
    w.run("scrivi_effetti", { automazioni: [{ bersaglio: "master" }] });
    expect(w.result().project.automation.master).toBeUndefined();
  });
});

describe("tom, shaker, Lead 2 e send", () => {
  it("il coach scrive tom, shaker e melodia_2 con il suo suono", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_pattern", {
      ...base,
      tom: [13, 15],
      shaker: [2, 4],
      melodia_2: [{ step: 3, nota: 79, lunghezza: 2 }],
      onda_lead2: "bell",
      velocity: [{ riga: "melodia_2", step: 3, valore: 1 }],
    });
    const p = w.result().project;
    const A = p.patterns.A;
    expect(A.drums.tom[12] && A.drums.shaker[1]).toBe(true);
    expect(A.lead2[2]).toEqual([79]);
    expect(A.len).toEqual({ "m2:79": 2 });
    expect(A.vel).toEqual({ m2: 1 });
    expect(p.lead2Sound.wave).toBe("bell");
    expect(p.leadSound.wave).toBe("sawtooth"); // il primo lead non cambia
  });

  it("send verso un bus Rev", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", { bus: [{ bus: "bus2", nome: "Rev", send: [{ canale: "clap", quantita: 0.3 }, { canale: "lead", quantita: 0.25 }] }] });
    const p = w.result().project;
    expect(p.mixer.clap.sends).toEqual({ bus2: 0.3 });
    expect(p.mixer.lead.sends).toEqual({ bus2: 0.25 });
    expect(p.mixer.clap.out).toBe("bus1"); // l'uscita normale resta dov'era
    expect(p.buses.bus2).toMatchObject({ name: "Rev", shown: true });
    expect(describeProject(p, "t", "A")).toContain("send: Clap 30%, Lead 25%");
  });
});

describe("bus dentro bus dal coach", () => {
  it("uscita del bus, e il giro chiuso si corregge da solo", () => {
    const w = createStudioWriter(starterProject(), "A");
    w.run("scrivi_effetti", { bus: [{ bus: "bus2", nome: "Ritmica" }, { bus: "bus1", uscita: "bus2" }, { bus: "bus2", uscita: "bus1" }] });
    const p = w.result().project;
    expect([p.buses.bus1.out, p.buses.bus2.out].filter(Boolean)).toHaveLength(1);
    w.run("scrivi_effetti", { bus: [{ bus: "bus2", uscita: "master" }, { bus: "bus1", uscita: "bus2" }] });
    const q = w.result().project;
    expect(q.buses.bus1.out).toBe("bus2");
    expect(q.buses.bus2.out).toBeUndefined();
    expect(describeProject(q, "t", "A")).toContain('(esce in bus2)');
  });
});

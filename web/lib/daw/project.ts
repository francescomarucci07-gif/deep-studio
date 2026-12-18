// Il progetto dello studio nel browser: 16 pattern da una battuta (A–P) con batteria, bassline, accordi
// e melodia (lead), una canzone (da 16 a 256 battute) che dice quale pattern suona, suoni dei synth, mixer.
// È anche il JSON salvato in projects.data, quindi ogni campo ha un default (vedi normalize).
import { isKit, KITS, type KitId } from "./kits";
import { keyName, normKey, type Key } from "./scale";
import { INSERT_SLOTS, isPluginType, normalizeSlot, pluginParams, PLUGINS, type PluginParam, type PluginSlot, type PluginType, toUnit, fromUnit } from "./plugins";

export const STEPS = 16;
// La canzone parte da 16 battute e cresce quanto serve. Il tetto (256 battute: a 124 BPM più di 8 minuti)
// protegge l'export: il browser costruisce tutto il WAV in memoria.
export const MIN_SONG_BARS = 16;
export const MAX_SONG_BARS = 256;

export const DRUMS = [
  { id: "kick", label: "Kick" },
  { id: "clap", label: "Clap" },
  { id: "hat", label: "Hi-hat" },
  { id: "openhat", label: "Open hat" },
  { id: "perc", label: "Perc" },
  { id: "tom", label: "Tom" },
  { id: "shaker", label: "Shaker" },
] as const;
// le righe di batteria aggiunte dopo (19 nov): nei progetti di prima seguono il routing del kick
const NEW_DRUMS: DrumId[] = ["tom", "shaker"];
export type DrumId = (typeof DRUMS)[number]["id"];
export type ChannelId = DrumId | "bass" | "chords" | LeadInst | SampleCh | AudioTrack;
// I canali Sample (1 dic, ADR-0002): fino a 4 sample propri (I miei sample), ognuno con il suo canale nel mixer. Il
// progetto dice quale sample suona in ogni canale (project.samples), il pattern su quali step (pattern.smp).
export const SAMPLE_CHANNELS = ["smp1", "smp2", "smp3", "smp4"] as const;
export type SampleCh = (typeof SAMPLE_CHANNELS)[number];
export const isSampleCh = (v: unknown): v is SampleCh => SAMPLE_CHANNELS.includes(v as SampleCh);
// Le tracce audio della Song (3 dic): come le clip audio della Playlist di FL. Una clip è una registrazione (I miei
// sample) che parte all'inizio di una battuta della canzone e suona per tutta la sua durata, alla sua velocità, sul canale
// della sua traccia (Audio 1–4: mixer, FX, insert, Send, automazioni come gli altri). Suona solo in Song, non nei pattern.
export const AUDIO_TRACKS = ["aud1", "aud2", "aud3", "aud4"] as const;
export type AudioTrack = (typeof AUDIO_TRACKS)[number];
export const isAudioTrack = (v: unknown): v is AudioTrack => AUDIO_TRACKS.includes(v as AudioTrack);
export const MAX_CLIPS = 32;
// start/end: il pezzo del file che suona, in secondi (end 0 = fino alla fine); gain: 0–1.5 (1 = com'è)
// shift: secondi, ±0,5 (+ = la clip parte dopo l'inizio della battuta, − = salta i primi istanti: per rimetterla a tempo)
// fadeIn/fadeOut: secondi di dissolvenza all'inizio e alla fine del pezzo tagliato (mancano = 3 ms, contro i click)
export type Clip = {
  id: string;
  track: AudioTrack;
  bar: number;
  sample: string;
  path: string;
  nome: string;
  durata: number;
  start: number;
  end: number;
  gain: number;
  shift?: number;
  fadeIn?: number;
  fadeOut?: number;
  pub?: string;
  // intonata: orig = la registrazione di prima (resta in I miei sample, si torna lì con un clic), tune = la forza usata (%)
  orig?: ClipSource;
  tune?: number;
  // la copia intonata quando la clip è tornata all'originale: il prossimo Intona la riusa (una copia per clip)
  tuned?: ClipSource;
};
export type ClipSource = { sample: string; path: string; nome: string };
export type ClipPatch = Partial<Pick<Clip, "bar" | "track" | "start" | "end" | "gain" | "shift" | "fadeIn" | "fadeOut" | "sample" | "path" | "nome" | "orig" | "tune" | "tuned">>;
export const CLIP_MAX_SHIFT = 0.5;
export const CLIP_MAX_FADE = 8;
// un riferimento a un sample (la registrazione originale o la copia intonata), solo se il percorso è valido
function clipSource(x: unknown): ClipSource | null {
  const o = x as Partial<ClipSource> | null;
  if (!o || typeof o !== "object" || typeof o.path !== "string" || !SAMPLE_PATH.test(o.path) || typeof o.sample !== "string") return null;
  return { sample: o.sample.slice(0, 40), path: o.path, nome: typeof o.nome === "string" ? o.nome.slice(0, 60) : "Audio" };
}
export const clipSeconds = (c: Clip) => Math.max(0.01, (c.end > c.start ? c.end : c.durata) - c.start);
export const barSeconds = (bpm: number) => (STEPS * 60) / bpm / 4;
// la battuta dopo l'ultima in cui la clip suona ancora (lo spostamento la allunga o la accorcia)
export const clipEndBar = (c: Clip, bpm: number) =>
  c.bar + Math.max(1, Math.ceil(Math.max(0.01, clipSeconds(c) + (c.shift ?? 0)) / barSeconds(bpm) - 1e-6));
// le due dissolvenze, accorciate se insieme sono più lunghe della clip
export function clipFades(c: Clip): { fi: number; fo: number } {
  const len = clipSeconds(c);
  let fi = Math.max(0.003, c.fadeIn ?? 0);
  let fo = Math.max(0.003, c.fadeOut ?? 0);
  if (fi + fo > len) {
    const k = len / (fi + fo);
    fi *= k;
    fo *= k;
  }
  return { fi, fo };
}
// il volume della clip a "pos" secondi dal suo inizio (dissolvenze comprese)
export function clipEnvelope(c: Clip, pos: number): number {
  const { fi, fo } = clipFades(c);
  const len = clipSeconds(c);
  return c.gain * Math.max(0, Math.min(1, pos / fi, (len - pos) / fo));
}
// start/end: il taglio in secondi (end 0 = fino alla fine); pitch: semitoni, -12…12 (come un campionatore: cambia anche
// la velocità)
// fit: "adatta al tempo", quanti battiti deve durare il pezzo tagliato al BPM del progetto (0 = la sua durata naturale);
// mode: come ci arriva, resample (più lento = più grave, come un giradischi) o stretch (cambia la durata, non il tono)
export type SampleSlot = {
  id: string;
  path: string;
  nome: string;
  durata: number;
  start: number;
  end: number;
  pitch: number;
  fit?: number;
  mode?: SampleMode;
  // la copia per i link di ascolto e gli esercizi (bucket "samples-pubblici", <codice>/smpN.mp3 o .wav): la usa chi non può leggere
  // l'originale privato (share-samples.ts)
  pub?: string;
};
export const SAMPLE_PITCH = 12;
export const SAMPLE_FITS = [0, 0.5, 1, 2, 4, 8, 16] as const;
export type SampleMode = "resample" | "stretch";
// Come suona un sample: rate = velocità di lettura (1 = com'è; include il tono), stretch = quanto allungare il pezzo
// prima (1 = niente; solo in modalità stretch). Con fit acceso il pezzo dura esattamente fit battiti.
export function samplePlayback(s: SampleSlot, bpm: number): { rate: number; stretch: number; seconds: number } {
  const src = Math.max(0.001, (s.end > s.start ? s.end : s.durata) - s.start);
  const tone = 2 ** (s.pitch / 12);
  if (!s.fit) return { rate: tone, stretch: 1, seconds: src / tone };
  const target = (s.fit * 60) / bpm;
  if (s.mode === "stretch") return { rate: tone, stretch: (target * tone) / src, seconds: target };
  return { rate: (tone * src) / target, stretch: 1, seconds: target };
}
// la chiave del pezzo già allungato (sample-buffers.ts): cambia se cambiano taglio o allungamento
export const stretchKey = (s: SampleSlot, stretch: number) => `${s.path}|${s.start.toFixed(3)}|${s.end.toFixed(3)}|${stretch.toFixed(4)}`;
// I due lead (19 nov): stesso synth polifonico, suono, note e canale propri. Nelle chiavi di lunghezze e velocity il
// lead è "l" (l5, l5:72), il Lead 2 è "m" (m5, m5:72), il basso "b".
export const LEADS = ["lead", "lead2"] as const;
export type LeadInst = (typeof LEADS)[number];
export const isLeadInst = (v: unknown): v is LeadInst => v === "lead" || v === "lead2";
export const NOTE_PREFIX = { bass: "b", lead: "l", lead2: "m" } as const;
export const LEAD_LABEL: Record<LeadInst, string> = { lead: "Lead", lead2: "Lead 2" };

// Accordi: uno per battito (4 per battuta). root = nota da 0 (Do) a 11 (Si)
export const BEATS = 4;
export const CHORD_TYPES = ["min", "maj", "min7", "maj7", "dom7", "min9", "sus2", "sus4"] as const;
export type ChordType = (typeof CHORD_TYPES)[number];
export type Chord = { root: number; type: ChordType };
export const CHORD_LAYERS = 3; // accordi sovrapposti sullo stesso battito, al massimo
// I suoni degli accordi. "hold" = tiene fino all'accordo dopo (tappeto); gli altri sono colpi o note che si spengono.
export const CHORD_STYLES = {
  pad: { label: "Pad", hint: "tappeto lungo e morbido (deep house)", hold: true },
  stab: { label: "Stab", hint: "colpo corto sul battito (house, tech house)", hold: false },
  strings: { label: "Strings", hint: "archi lenti e larghi", hold: true },
  organ: { label: "Organ", hint: "l'organo della house classica anni '90", hold: true },
  epiano: { label: "E-piano", hint: "piano elettrico tipo Rhodes, caldo", hold: true },
  pluck: { label: "Pluck", hint: "accordo pizzicato che si spegne subito", hold: false },
} as const;
export type ChordStyle = keyof typeof CHORD_STYLES;
const CHORD_INTERVALS: Record<ChordType, number[]> = {
  min: [0, 3, 7],
  maj: [0, 4, 7],
  min7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dom7: [0, 4, 7, 10],
  min9: [0, 3, 7, 10, 14],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
};
const CHORD_SUFFIX: Record<ChordType, string> = {
  min: "m",
  maj: "",
  min7: "m7",
  maj7: "maj7",
  dom7: "7",
  min9: "m9",
  sus2: "sus2",
  sus4: "sus4",
};
// Note MIDI dell'accordo: fondamentale nell'ottava di Do3 (48–59), il resto sopra
export const chordNotes = (c: Chord) => CHORD_INTERVALS[c.type].map((i) => 48 + c.root + i);

// 16 pattern, da A a P (una traccia da club ha di solito 6–10 sezioni diverse)
export const SLOTS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "P"] as const;
export type Slot = (typeof SLOTS)[number];
export const isSlot = (v: unknown): v is Slot => SLOTS.includes(v as Slot);
// otto colori che si ripetono (A e I hanno lo stesso colore): la lettera sulla battuta li distingue
export const slotColor = (s: Slot) => SLOTS.indexOf(s) % 8;

// I pattern da mostrare: quelli fino all'ultimo usato (pieno, in modifica o nella canzone), più uno libero
// per crearne uno nuovo; almeno A–D.
export function visibleSlots(p: Project, editing: Slot): Slot[] {
  let last = Math.max(3, SLOTS.indexOf(editing));
  SLOTS.forEach((s, i) => {
    if (!isEmptyPattern(p.patterns[s]) || p.song.includes(s)) last = Math.max(last, i);
  });
  return SLOTS.slice(0, Math.min(SLOTS.length, last + 2));
}

// Righe del piano roll del basso, dall'alto in basso: da La2 a La1 (MIDI 45 → 33)
export const BASS_LOW = 33;
export const BASS_HIGH = 45;
// I suoni del basso (il campo si chiama ancora "wave": i progetti di prima avevano solo sawtooth e square)
export const BASS_WAVES = {
  sawtooth: { label: "Saw", hint: "dente di sega con filtro: pieno, classico" },
  square: { label: "Square", hint: "quadra: vuoto e rotondo" },
  sub: { label: "Sub", hint: "sinusoide pura: solo peso, profondo" },
  reese: { label: "Reese", hint: "due seghe stonate che girano (deep, tech, dnb)" },
  acid: { label: "Acid", hint: "filtro risonante che schiocca, stile 303" },
  organ: { label: "Organ", hint: "basso d'organo della house anni '90" },
  pluck: { label: "Pluck", hint: "corto e pizzicato" },
} as const;
export type Wave = keyof typeof BASS_WAVES;
export type NoteLength = "corta" | "lunga"; // lunga = la nota tiene fino alla successiva, come un 808

// Melodia (lead): due ottave, da Do4 a Do6 (MIDI 60 → 84)
export const LEAD_LOW = 60;
export const LEAD_HIGH = 84;
// I suoni del lead
export const LEAD_SOUNDS = {
  sawtooth: { label: "Saw", hint: "pieno e brillante" },
  square: { label: "Square", hint: "vuoto, 8 bit" },
  triangle: { label: "Tri", hint: "morbido come un flauto" },
  supersaw: { label: "Supersaw", hint: "7 seghe stonate, larghissimo (progressive)" },
  pluck: { label: "Pluck", hint: "nota pizzicata che si spegne" },
  bell: { label: "Bell", hint: "campana metallica (FM)" },
  epiano: { label: "E-piano", hint: "piano elettrico tipo Rhodes (FM)" },
  organ: { label: "Organ", hint: "organo, note piene" },
} as const;
export const LEAD_WAVES = Object.keys(LEAD_SOUNDS) as (keyof typeof LEAD_SOUNDS)[];
export const LEAD_VOICES = 6; // il lead è polifonico: fino a 6 note sullo stesso step, come un synth a 6 voci
export const emptyLead = () => Array.from({ length: STEPS }, () => [] as number[]);
export type LeadWave = (typeof LEAD_WAVES)[number];

// out: dove esce il canale, come il routing del mixer di FL: dritto al master o in un bus (gruppo)
// sends: come in FL, il canale manda anche una parte del suono a uno o più bus (per esempio un bus "Rev" condiviso),
// oltre alla sua uscita normale. 0–1 per bus; il segnale parte dopo fader e filtro. Manca = nessun send.
export type Channel = { volume: number; muted: boolean; out: Out; sends?: Partial<Record<BusId, number>> };

// I bus: tracce di gruppo del mixer. Più canali entrano in un bus (per esempio tutta la batteria in "Drums"),
// il bus ha il suo fader e i suoi plugin, poi va al master. shown = si vede nel mixer.
export const BUS_IDS = ["bus1", "bus2", "bus3", "bus4"] as const;
export type BusId = (typeof BUS_IDS)[number];
// out: dove esce il bus. Manca = master; un altro bus = bus dentro bus (20 nov), come il routing di FL.
export type Bus = { name: string; volume: number; muted: boolean; shown: boolean; out?: BusId };
export type Out = "master" | BusId;
export const isBus = (v: unknown): v is BusId => BUS_IDS.includes(v as BusId);
export const BUS_UNITY = 0.8; // il fader del bus a 0.8 = volume invariato (si può alzare fino a +1,9 dB)
// dove si possono mettere i plugin: master, canali e bus
export type MixTarget = AutoTarget | BusId;

// Effetti di ogni canale. filter: -1…1 come il filtro di un mixer da DJ (sinistra = passa-basso,
// il suono si chiude; destra = passa-alto, si assottiglia; 0 = spento). reverb e delay: 0…1 di send.
export type ChannelFx = { filter: number; reverb: number; delay: number };
export const CHANNEL_IDS: ChannelId[] = [...DRUMS.map((d) => d.id), "bass", "chords", "lead", "lead2", ...SAMPLE_CHANNELS, ...AUDIO_TRACKS];

// Il sidechain del kick: a ogni colpo i canali di `to` scendono di `depth` (0.8 = all'80%, cioè a un quinto del volume) e
// risalgono in linea retta in `release` step (sedicesimi). È il "pompaggio" della house; la batteria non si abbassa.
export type Sidechain = { depth: number; release: number; to: ChannelId[] };
export const SC_TARGETS: ChannelId[] = ["bass", "chords", "lead", "lead2", ...SAMPLE_CHANNELS, ...AUDIO_TRACKS];
export const SC_DEFAULT: Sidechain = { depth: 0.8, release: 2.5, to: ["bass", "chords"] };
export const SC_RELEASE = [1, 8] as const;
export const scOf = (p: Pick<Project, "sc">): Sidechain => p.sc ?? SC_DEFAULT;
function normSc(x: unknown): Sidechain | undefined {
  if (!x || typeof x !== "object") return undefined;
  const r = x as Record<string, unknown>;
  const to = Array.isArray(r.to) ? SC_TARGETS.filter((c) => (r.to as unknown[]).includes(c)) : SC_DEFAULT.to;
  const sc = {
    depth: Math.round(clamp(r.depth, 0, 1, SC_DEFAULT.depth) * 100) / 100,
    release: Math.round(clamp(r.release, SC_RELEASE[0], SC_RELEASE[1], SC_DEFAULT.release) * 2) / 2,
    to,
  };
  // uguale a quello di base = non si salva
  const same = sc.depth === SC_DEFAULT.depth && sc.release === SC_DEFAULT.release && sc.to.join() === SC_DEFAULT.to.join();
  return same ? undefined : sc;
}


// Automazioni: il filtro del master o di un canale, un valore (o null) per ogni battito della canzone
// (AUTO_RES per battuta, dal 16 dic: prima era uno per battuta, normalize converte). Tra due punti il valore scorre in modo graduale; prima del primo e dopo l'ultimo resta fermo.
export type AutoTarget = "master" | ChannelId;
export const AUTO_TARGETS: AutoTarget[] = ["master", ...CHANNEL_IDS];
export const MIX_TARGETS: MixTarget[] = [...AUTO_TARGETS, ...BUS_IDS];
export type Lane = (number | null)[];
export const AUTO_RES = 4; // punti per battuta: uno per battito
// i quattro gruppi di corsie del progetto (filtro, volume, send, plugin)
export const AUTO_GROUPS = ["automation", "volAuto", "sendAuto", "plugAuto"] as const;
export type AutoGroup = (typeof AUTO_GROUPS)[number];
// Curve (18 dic): la forma del tratto tra un punto e il successivo, da -1 (veloce all'inizio, poi si assesta) a 1 (lento
// all'inizio, esplode alla fine); 0 = dritto e non si salva. Chiave "gruppo|corsia" (es. "automation|master"), dentro
// { battito del punto da cui parte il tratto: curva }.
export type Curves = Record<string, Record<number, number>>;
export type LaneCurve = Record<number, number>;
export const curveKey = (g: AutoGroup, k: string) => `${g}|${k}`;
// t da 0 a 1 lungo il tratto → quanto del salto è già fatto
export const curveShape = (t: number, k: number) => (k ? t ** (2 ** (k * 2.5)) : t);

// Forme pronte per la pagina Auto: si stendono sulle battute selezionate (beats = battiti selezionati) tra un valore basso
// e uno alto della corsia. v = un valore per battito (null = niente punto), c = le curve dei tratti (battito dall'inizio).
export const AUTO_SHAPES = [
  { id: "build", nome: "Build", info: "sale piano e si apre tutto alla fine, come prima di un drop" },
  { id: "discesa", nome: "Discesa", info: "scende subito e si assesta: chiude una sezione" },
  { id: "onda", nome: "Onda", info: "sale fino a metà e riscende: un filtro che respira" },
  { id: "pompa", nome: "Pompa", info: "giù sull'1 e sul 3, su sul 2 e sul 4: pompa ogni due battiti" },
  { id: "taglio", nome: "Taglio", info: "resta su e si chiude di colpo sull'ultimo battito" },
] as const;
export type AutoShapeId = (typeof AUTO_SHAPES)[number]["id"];

export function autoShape(id: AutoShapeId, beats: number, lo: number, hi: number) {
  const n = Math.max(1, Math.floor(beats));
  const v: (number | null)[] = Array(n).fill(null);
  const c: Record<number, number> = {};
  const r = (x: number) => Math.round(x * 100) / 100;
  const last = n - 1;
  if (id === "build" || id === "discesa") {
    v[0] = id === "build" ? lo : hi;
    if (last > 0) {
      v[last] = id === "build" ? hi : lo;
      c[0] = id === "build" ? 0.6 : -0.6;
    }
  } else if (id === "onda") {
    const mid = Math.round(last / 2);
    v[0] = lo;
    if (mid > 0) v[mid] = hi;
    if (last > mid) v[last] = lo;
  } else if (id === "pompa") {
    const down = r(hi - (hi - lo) * 0.7); // non fino in fondo: un respiro, non un buco
    for (let i = 0; i < n; i++) {
      v[i] = i % 2 ? hi : down;
      if (i < last) c[i] = i % 2 ? 0.7 : -0.6; // risale subito, poi resta su e ricade sul battito
    }
  } else {
    v[0] = hi;
    if (last > 0) {
      v[last] = lo;
      if (last > 1) v[last - 1] = hi;
      c[Math.max(0, last - 1)] = 1;
    }
  }
  return { v: v.map((x) => (x === null ? null : r(x))), c };
}

// Automazioni dei send (10 dic): una corsia per canale e per send, 0–1 come la manopola. Chiave "canale.send":
// "clap.rev" (send di riverbero), "lead.dly" (send di delay), "chords.bus2" (send verso un bus).
export const SEND_KINDS = ["rev", "dly", ...BUS_IDS] as const;
export type SendKind = (typeof SEND_KINDS)[number];
export type SendKey = `${ChannelId}.${SendKind}`;
export const sendKey = (ch: ChannelId, kind: SendKind) => `${ch}.${kind}` as SendKey;
export const SEND_KEYS: SendKey[] = CHANNEL_IDS.flatMap((c) => SEND_KINDS.map((k) => sendKey(c, k)));
export function parseSendKey(key: string): { ch: ChannelId; kind: SendKind } | null {
  const [ch, kind] = key.split(".");
  return CHANNEL_IDS.includes(ch as ChannelId) && SEND_KINDS.includes(kind as SendKind) ? { ch: ch as ChannelId, kind: kind as SendKind } : null;
}
// Automazioni delle manopole dei plugin (10 dic): chiave "bersaglio:slot:plugin:manopola" (slot da 0), per esempio
// "lead:1:delay:mix". La corsia va da 0 a 1 = dal minimo al massimo della manopola. Se nello slot c'è un altro plugin,
// la corsia sparisce (normalize). Solo le manopole che si possono programmare nel tempo (auto !== false).
export type PlugKey = `${MixTarget}:${number}:${PluginType}:${string}`;
export const plugKey = (target: MixTarget, slot: number, type: PluginType, param: string) => `${target}:${slot}:${type}:${param}` as PlugKey;
export function parsePlugKey(key: string): { target: MixTarget; slot: number; type: PluginType; param: PluginParam } | null {
  const [target, slot, type, param] = key.split(":");
  const i = Number(slot);
  if (!MIX_TARGETS.includes(target as MixTarget) || !Number.isInteger(i) || i < 0 || i >= INSERT_SLOTS || !isPluginType(type)) return null;
  const def = pluginParams(type).find((q) => q.id === param && q.auto !== false);
  return def ? { target: target as MixTarget, slot: i, type, param: def } : null;
}
// valore della manopola ↔ posizione 0–1 nella corsia (le frequenze in ottave): stanno in plugins.ts
export { toUnit, fromUnit };
// c'è almeno una corsia sulle manopole di quello slot?
export function plugAutomated(p: Project, target: MixTarget, slot: number): boolean {
  const pre = `${target}:${slot}:`;
  return Object.keys(p.plugAuto ?? {}).some((k) => k.startsWith(pre));
}
// dopo una modifica agli insert: via le corsie degli slot che non hanno più quel plugin
export function dropStalePlugAuto(p: Project) {
  for (const k of Object.keys(p.plugAuto ?? {}) as PlugKey[]) {
    const x = parsePlugKey(k);
    if (!x || p.inserts[x.target][x.slot]?.type !== x.type) delete p.plugAuto![k];
  }
  if (p.plugAuto && !Object.keys(p.plugAuto).length) delete p.plugAuto;
}
// due slot si scambiano di posto: le corsie vanno con il loro plugin
export function swapPlugAuto(p: Project, target: MixTarget, a: number, b: number) {
  if (!p.plugAuto) return;
  const next: Partial<Record<PlugKey, Lane>> = {};
  for (const [k, lane] of Object.entries(p.plugAuto) as [PlugKey, Lane][]) {
    const x = parsePlugKey(k);
    const slot = x && x.target === target && (x.slot === a || x.slot === b) ? (x.slot === a ? b : a) : x?.slot;
    next[x && slot !== undefined ? plugKey(x.target, slot, x.type, x.param.id) : k] = lane;
  }
  p.plugAuto = next;
}
function cleanPlugAuto(raw: unknown, inserts: Project["inserts"], bars: number, res: number) {
  if (!raw || typeof raw !== "object") return {};
  const valid = Object.keys(raw).filter((k) => {
    const x = parsePlugKey(k);
    return x && inserts[x.target][x.slot]?.type === x.type;
  });
  const lanes = cleanLanes(raw, valid, bars, 0, res);
  return Object.keys(lanes).length ? { plugAuto: lanes as Partial<Record<PlugKey, Lane>> } : {};
}

// il valore del send fuori dall'automazione (la manopola)
export function sendValue(p: Project, ch: ChannelId, kind: SendKind) {
  return kind === "rev" ? p.fx[ch].reverb : kind === "dly" ? p.fx[ch].delay : (p.mixer[ch].sends?.[kind] ?? 0);
}

export type Pattern = {
  drums: Record<DrumId, boolean[]>;
  bass: (number | null)[]; // una nota MIDI per step, oppure null
  chords: Chord[][]; // per ogni battito gli accordi che suonano insieme (vuoto = continua quello prima o niente), max 3
  lead: number[][]; // la melodia: per ogni step le note MIDI che suonano insieme (vuoto = niente), max 6
  lead2: number[][]; // il secondo lead, come il primo
  sounds?: Sounds; // il suono proprio di questo pattern (basso, accordi, lead); manca = quello del progetto
  len?: Record<string, number>; // lunghezza in step delle note lunghe (chiavi di lenKey); manca = nota di uno step
  vel?: Record<string, number>; // velocity (forza) dei colpi e delle note, 0.1–1; manca = VEL_DEFAULT
  bars?: PatternBars; // quante battute è lungo il pattern (manca = 1); le righe sono lunghe STEPS × bars
  smp?: Partial<Record<SampleCh, boolean[]>>; // gli step dei canali Sample (solo quelli con almeno un colpo)
};

// Pattern lunghi (come in FL): 1, 2 o 4 battute. Gli step si contano dall'inizio del pattern (0–63), i battiti degli
// accordi pure (0–15). Nella canzone ogni casella è una battuta: più caselle di fila con lo stesso pattern lungo
// suonano le sue battute una dopo l'altra (vedi barOf).
export const PATTERN_BARS = [1, 2, 4] as const;
export type PatternBars = (typeof PATTERN_BARS)[number];
export const patBars = (pat: Pattern): PatternBars => pat.bars ?? 1;
export const patSteps = (pat: Pattern) => STEPS * patBars(pat);
// quale battuta del pattern suona alla battuta b di una fila (la canzone, o il piano dell'export): conto le caselle
// uguali di fila prima di b
export function barOf(p: Project, row: (Slot | null)[], b: number) {
  const s = row[b];
  if (!s) return 0;
  let k = 0;
  for (let i = b - 1; i >= 0 && row[i] === s; i--) k++;
  return k % patBars(p.patterns[s]);
}
// Cambia la lunghezza di un pattern. Allungando copia le battute che ci sono (un groove da 1 battuta portato a 2 suona
// uguale: poi cambi la seconda); accorciando toglie le battute in più, con le loro lunghezze e velocity.
export function setPatternBars(pat: Pattern, n: PatternBars) {
  const old = patBars(pat);
  if (n === old) return;
  const from = STEPS * old;
  const to = STEPS * n;
  const grow = <T,>(a: T[], size: number, copy: (x: T) => T) => Array.from({ length: size }, (_, i) => copy(a[i % a.length]));
  for (const { id } of DRUMS) pat.drums[id] = grow(pat.drums[id], to, (x) => x);
  pat.bass = grow(pat.bass, to, (x) => x);
  for (const r of LEADS) pat[r] = grow(pat[r], to, (x) => [...x]);
  if (pat.smp) for (const c of SAMPLE_CHANNELS) if (pat.smp[c]) pat.smp[c] = grow(pat.smp[c]!, to, (x) => x);
  pat.chords = grow(pat.chords, (to / STEPS) * BEATS, (x) => x.map((c) => ({ ...c })));
  // le chiavi di lunghezze e velocity hanno lo step dentro: le copio sulle battute nuove, o tolgo quelle fuori
  const remap = (rec: Record<string, number> | undefined) => {
    if (!rec) return undefined;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(rec)) {
      const m = /^([a-z]+)(\d+)(:\d+)?$/.exec(k);
      if (!m) continue;
      const i = Number(m[2]);
      const per = m[1] === "c" ? (old * BEATS) : from; // gli accordi si contano a battiti
      const lim = m[1] === "c" ? (n * BEATS) : to;
      for (let j = i; j < lim; j += per) if (j < lim) out[`${m[1]}${j}${m[3] ?? ""}`] = v;
    }
    return Object.keys(out).length ? out : undefined;
  };
  const len = remap(pat.len);
  const vel = remap(pat.vel);
  if (len) pat.len = len;
  else delete pat.len;
  if (vel) pat.vel = vel;
  else delete pat.vel;
  if (n === 1) delete pat.bars;
  else pat.bars = n;
}

// Velocity: quanto forte suona un colpo o una nota, come la forza su un tasto. 0.8 = normale (i progetti di prima),
// 1 = accento (+1,9 dB), sotto = più piano. Chiavi: "hat3" = l'hi-hat dello step 4, "b5" = il basso dello step 6,
// "l5" = tutte le note del lead dello step 6 ("m5" per il Lead 2), "c2" = gli accordi del battito 3.
export const VEL_DEFAULT = 0.8;
export const VEL_MIN = 0.1;
export const velOf = (pat: Pattern, key: string) => pat.vel?.[key] ?? VEL_DEFAULT;
export const velGain = (v: number) => v / VEL_DEFAULT; // il volume rispetto al normale
export function setVel(pat: Pattern, key: string, v: number) {
  const x = Math.round(Math.max(VEL_MIN, Math.min(1, v)) * 100) / 100;
  if (Math.abs(x - VEL_DEFAULT) < 0.005) {
    if (pat.vel) {
      delete pat.vel[key];
      if (Object.keys(pat.vel).length === 0) delete pat.vel;
    }
  } else pat.vel = { ...pat.vel, [key]: x };
}
// la chiave esiste solo se c'è qualcosa che suona lì
function velKeyLive(pat: Pattern, key: string) {
  const m = /^(openhat|kick|clap|hat|perc|tom|shaker|b|l|m|c)(\d+)$/.exec(key);
  if (!m) return false;
  const i = Number(m[2]);
  if (m[1] === "b") return i < pat.bass.length && pat.bass[i] !== null;
  if (m[1] === "l") return i < pat.lead.length && pat.lead[i].length > 0;
  if (m[1] === "m") return i < pat.lead2.length && pat.lead2[i].length > 0;
  if (m[1] === "c") return i < pat.chords.length && pat.chords[i].length > 0;
  return i < pat.bass.length && pat.drums[m[1] as DrumId][i];
}

// Lunghezza delle note (basso e lead), in step. Chiave: "b5" = la nota di basso dello step 6; "l5:72" = il Do5
// del lead dello step 6. Si salvano solo le note lunghe (2 step o più): le altre suonano come prima
// (con Legato tengono fino alla nota dopo). Una nota non va oltre la fine della battuta.
export type NoteInst = "bass" | LeadInst;
export const lenKey = (r: NoteInst, step: number, note: number) => (r === "bass" ? `b${step}` : `${NOTE_PREFIX[r]}${step}:${note}`);
export const noteLen = (pat: Pattern, r: NoteInst, step: number, note: number) => pat.len?.[lenKey(r, step, note)] ?? 1;
// la lunghezza più lunga possibile: fino a fine battuta, e senza coprire la nota dopo (stessa altezza; nel basso,
// che è mono, qualsiasi nota)
export function maxLen(pat: Pattern, r: NoteInst, step: number, note: number) {
  const end = pat.bass.length; // fino alla fine del pattern (anche lungo)
  for (let k = step + 1; k < end; k++) {
    if (r === "bass" ? pat.bass[k] !== null : pat[r][k].includes(note)) return k - step;
  }
  return end - step;
}
// scrive una lunghezza (1 = nota corta: la chiave sparisce)
export function setNoteLen(pat: Pattern, r: NoteInst, step: number, note: number, len: number) {
  const key = lenKey(r, step, note);
  const l = Math.max(1, Math.min(Math.round(len), maxLen(pat, r, step, note)));
  if (l > 1) pat.len = { ...pat.len, [key]: l };
  else if (pat.len) {
    delete pat.len[key];
    if (Object.keys(pat.len).length === 0) delete pat.len;
  }
}

// I suoni dei synth. Il progetto ha un suono "di base" per strumento; un pattern può averne uno suo,
// come in FL quando cloni un canale per dare a un pattern un timbro diverso.
export type BassSound = { wave: Wave; cutoff: number; length: NoteLength };
export type ChordSound = { style: ChordStyle; cutoff: number };
export type LeadSound = { wave: LeadWave; cutoff: number; length: NoteLength };
export type SoundInst = "bass" | "chords" | LeadInst;
export type Sounds = { bass?: BassSound; chords?: ChordSound; lead?: LeadSound; lead2?: LeadSound };
export const SOUND_KEY = { bass: "bassSound", chords: "chordSound", lead: "leadSound", lead2: "lead2Sound" } as const;

// il suono con cui suona uno strumento in un pattern
export function soundOf<K extends SoundInst>(p: Project, pat: Pattern, k: K): Required<Sounds>[K] {
  return (pat.sounds?.[k] ?? p[SOUND_KEY[k]]) as Required<Sounds>[K];
}

export type Project = {
  version: 2;
  bpm: number;
  swing: number; // 0–0.5: quanto ritardano gli step pari, come lo swing di FL
  patterns: Record<Slot, Pattern>;
  song: (Slot | null)[]; // da MIN_SONG_BARS a MAX_SONG_BARS battute; null = battuta vuota
  kit: KitId; // il timbro della batteria (kits.ts)
  bassSound: BassSound; // suoni di base: valgono nei pattern senza suono proprio
  chordSound: ChordSound;
  leadSound: LeadSound;
  lead2Sound: LeadSound;
  fx: Record<ChannelId, ChannelFx>;
  masterFilter: number; // -1…1, come i filtri dei canali
  automation: Partial<Record<AutoTarget, Lane>>;
  // automazioni del volume (fader 0–1 per battuta; per i bus BUS_UNITY = volume invariato, per il master 1 = normale)
  volAuto?: Partial<Record<MixTarget, Lane>>;
  sendAuto?: Partial<Record<SendKey, Lane>>; // automazioni dei send (vedi SEND_KINDS)
  plugAuto?: Partial<Record<PlugKey, Lane>>; // automazioni delle manopole dei plugin (vedi PlugKey)
  inserts: Record<MixTarget, (PluginSlot | null)[]>; // i plugin di master, canali e bus, INSERT_SLOTS slot
  buses: Record<BusId, Bus>;
  sidechain: boolean; // il kick abbassa basso e accordi (o i canali di `sc`)
  sc?: Sidechain; // come abbassa il sidechain; manca = SC_DEFAULT (com'era prima del 15 dic)
  autoRes?: number; // punti di automazione per battuta: 4 (dal 16 dic, uno per battito); manca = 1, i progetti di prima
  curves?: Curves; // la forma dei tratti tra i punti delle automazioni; manca = tutti dritti
  key?: Key; // la tonalità (scale.ts): illumina le note nel Roll e la usa il coach; manca = nessuna
  samples?: Partial<Record<SampleCh, SampleSlot>>; // i sample dei canali Sample (manca = canale vuoto)
  clips?: Clip[]; // le clip audio della Song (tracce Audio 1–4); manca = nessuna
  // la consegna, se il progetto è un esercizio (scritto dall'insegnante o copiato da /esercizio/<codice>)
  esercizio?: Esercizio;
  mixer: Record<ChannelId, Channel>;
};

export type Esercizio = { titolo: string; consegna: string };
export const ESERCIZIO_TITOLO_MAX = 120;
export const ESERCIZIO_CONSEGNA_MAX = 1500;
// i sample dei canali: solo percorsi nella forma <utente>/<id>.mp3 (o .wav, quelli di prima e il piano Pro), taglio e tono dentro i limiti
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SAMPLE_PATH = new RegExp(`^${UUID}/${UUID}\\.(wav|mp3)$`);
export function normSamples(v: unknown): Project["samples"] | undefined {
  const r = (v && typeof v === "object" ? v : {}) as Record<string, Partial<SampleSlot>>;
  const out: Partial<Record<SampleCh, SampleSlot>> = {};
  for (const c of SAMPLE_CHANNELS) {
    const x = r[c];
    if (!x || typeof x.path !== "string" || !SAMPLE_PATH.test(x.path) || typeof x.id !== "string") continue;
    const durata = clamp(x.durata, 0.01, 31, 1);
    const start = clamp(x.start, 0, durata, 0);
    const end = clamp(x.end, 0, durata, 0);
    out[c] = {
      id: x.id.slice(0, 40),
      path: x.path,
      nome: typeof x.nome === "string" && x.nome.trim() ? x.nome.trim().slice(0, 60) : "Sample",
      durata,
      start,
      end: end > start ? end : 0,
      pitch: Math.round(clamp(x.pitch, -SAMPLE_PITCH, SAMPLE_PITCH, 0)),
      ...(SAMPLE_FITS.includes(x.fit as (typeof SAMPLE_FITS)[number]) && x.fit ? { fit: x.fit } : {}),
      ...(x.mode === "stretch" ? { mode: "stretch" as const } : {}),
      ...(typeof x.pub === "string" && /^[A-Za-z0-9_-]{16,40}\/smp[1-4]\.(wav|mp3)$/.test(x.pub) ? { pub: x.pub } : {}),
    };
  }
  return Object.keys(out).length ? out : undefined;
}

export function normClips(v: unknown, songBars: number): Clip[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: Clip[] = [];
  const ids = new Set<string>();
  for (const raw of v.slice(0, MAX_CLIPS)) {
    const x = (raw && typeof raw === "object" ? raw : {}) as Partial<Clip>;
    if (typeof x.path !== "string" || !SAMPLE_PATH.test(x.path) || typeof x.sample !== "string" || !isAudioTrack(x.track)) continue;
    let id = typeof x.id === "string" && /^[A-Za-z0-9_-]{1,24}$/.test(x.id) ? x.id : newClipId();
    while (ids.has(id)) id = newClipId();
    ids.add(id);
    const durata = clamp(x.durata, 0.01, 600, 1);
    const start = clamp(x.start, 0, durata, 0);
    const end = clamp(x.end, 0, durata, 0);
    out.push({
      id,
      track: x.track,
      bar: Math.round(clamp(x.bar, 0, songBars - 1, 0)),
      sample: x.sample.slice(0, 40),
      path: x.path,
      nome: typeof x.nome === "string" && x.nome.trim() ? x.nome.trim().slice(0, 60) : "Audio",
      durata,
      start,
      end: end > start ? end : 0,
      gain: Math.round(clamp(x.gain, 0, 1.5, 1) * 100) / 100,
      ...optional("shift", Math.round(clamp(x.shift, -CLIP_MAX_SHIFT, CLIP_MAX_SHIFT, 0) * 1000) / 1000),
      ...optional("fadeIn", Math.round(clamp(x.fadeIn, 0, CLIP_MAX_FADE, 0) * 100) / 100),
      ...optional("fadeOut", Math.round(clamp(x.fadeOut, 0, CLIP_MAX_FADE, 0) * 100) / 100),
      ...(clipSource(x.orig) ? { orig: clipSource(x.orig)!, ...optional("tune", Math.round(clamp(x.tune, 0, 100, 0))) } : {}),
      ...(!x.orig && clipSource(x.tuned) ? { tuned: clipSource(x.tuned)! } : {}),
      ...(typeof x.pub === "string" && /^[A-Za-z0-9_-]{16,40}\/clip-[A-Za-z0-9_-]{1,24}\.(wav|mp3)$/.test(x.pub) ? { pub: x.pub } : {}),
    });
  }
  return out.length ? out : undefined;
}
// 0 = non si salva (il progetto resta piccolo e uguale a prima)
const optional = <K extends string>(k: K, v: number) => (v ? ({ [k]: v } as Record<K, number>) : {});
export const newClipId = () => Math.random().toString(36).slice(2, 10);

export function normEsercizio(v: unknown): Esercizio | undefined {
  const r = (v && typeof v === "object" ? v : {}) as Partial<Record<keyof Esercizio, unknown>>;
  const titolo = typeof r.titolo === "string" ? r.titolo.trim().slice(0, ESERCIZIO_TITOLO_MAX) : "";
  const consegna = typeof r.consegna === "string" ? r.consegna.trim().slice(0, ESERCIZIO_CONSEGNA_MAX) : "";
  return titolo || consegna ? { titolo: titolo || "Esercizio", consegna } : undefined;
}

export const NOTE_NAMES = ["Do", "Do#", "Re", "Re#", "Mi", "Fa", "Fa#", "Sol", "Sol#", "La", "La#", "Si"];
export const chordName = (c: Chord) => `${NOTE_NAMES[c.root]}${CHORD_SUFFIX[c.type]}`;
export function noteName(midi: number) {
  return `${NOTE_NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`;
}

const on = (...steps: number[]) => Array.from({ length: STEPS }, (_, i) => steps.includes(i));

export function emptyPattern(bars: PatternBars = 1): Pattern {
  const n = STEPS * bars;
  return {
    drums: Object.fromEntries(DRUMS.map(({ id }) => [id, Array(n).fill(false)])) as Pattern["drums"],
    bass: Array(n).fill(null),
    chords: Array.from({ length: BEATS * bars }, () => [] as Chord[]),
    lead: Array.from({ length: n }, () => [] as number[]),
    lead2: Array.from({ length: n }, () => [] as number[]),
    ...(bars > 1 ? { bars } : {}),
  };
}

export const isEmptyPattern = (p: Pattern) =>
  p.bass.every((n) => n === null) &&
  p.lead.every((n) => n.length === 0) &&
  p.lead2.every((n) => n.length === 0) &&
  p.chords.every((c) => c.length === 0) &&
  DRUMS.every(({ id }) => p.drums[id].every((s) => !s)) &&
  !Object.values(p.smp ?? {}).some((row) => row?.some(Boolean));

// La posizione di un punto per chi legge: "5" = battuta 5 (primo battito), "5.3" = battuta 5, terzo battito
// la curva del tratto che parte da quel punto, per chi legge: "~0.6" (dritto = niente)
const curveTag = (p: Project, g: AutoGroup, k: string, i: number) => {
  const c = laneCurve(p, g, k)?.[i];
  return c ? `~${c > 0 ? "+" : ""}${c.toFixed(1)}` : "";
};
export const autoPos = (i: number) => (i % AUTO_RES ? `${Math.floor(i / AUTO_RES) + 1}.${(i % AUTO_RES) + 1}` : `${i / AUTO_RES + 1}`);

// Valore di una corsia di automazione alla battuta "at" (anche con la virgola: 4.5 = metà della quinta).
// Prima del primo punto vale "base", cioè la manopola del filtro: un build che parte alla battuta 9
// non deve chiudere anche le battute 1–8. Tra due punti il valore scorre; dopo l'ultimo resta fermo.
export function laneValue(lane: Lane | undefined, at: number, base: number, curve?: LaneCurve): number {
  if (!lane) return base;
  const bar = at * AUTO_RES; // la corsia ha un punto per battito
  let prev = -1;
  let next = -1;
  for (let i = 0; i < lane.length; i++) {
    if (lane[i] === null) continue;
    if (i <= bar) prev = i;
    if (i >= bar && next < 0) next = i;
  }
  if (prev < 0) return base;
  if (next < 0 || next === prev) return lane[prev] as number;
  const a = lane[prev] as number;
  const b = lane[next] as number;
  return a + (b - a) * curveShape((bar - prev) / (next - prev), curve?.[prev] ?? 0);
}
// la curva di una corsia (undefined = tutti i tratti dritti)
export const laneCurve = (p: Project, g: AutoGroup, k: string): LaneCurve | undefined => p.curves?.[curveKey(g, k)];

// Il filtro DJ in frequenze: passa-basso da 20 kHz (aperto) a 200 Hz, passa-alto da 10 Hz a 4 kHz
export function filterFreqs(v: number) {
  const x = Math.max(-1, Math.min(1, v));
  return {
    lowpass: x < 0 ? 20000 * (200 / 20000) ** -x : 20000,
    highpass: x > 0 ? 10 * (4000 / 10) ** x : 10,
  };
}
export function filterLabel(v: number) {
  if (Math.abs(v) < 0.02) return "off";
  const f = filterFreqs(v);
  const hz = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${Math.round(n)}`);
  return v < 0 ? `LP ${hz(f.lowpass)}` : `HP ${hz(f.highpass)}`;
}

// La canzone dura fino all'ultima battuta usata (almeno 1)
// i bus all'inizio: nascosti, fader a volume invariato. Il primo si chiama Drums (la batteria è il gruppo più comune)
export function emptyBuses(): Project["buses"] {
  return Object.fromEntries(
    BUS_IDS.map((b, i) => [b, { name: i === 0 ? "Drums" : `Bus ${i + 1}`, volume: BUS_UNITY, muted: false, shown: false }]),
  ) as Project["buses"];
}

// nessun plugin: ogni canale e il master con INSERT_SLOTS slot vuoti
export function emptyInserts(): Project["inserts"] {
  return Object.fromEntries(MIX_TARGETS.map((t) => [t, Array(INSERT_SLOTS).fill(null)])) as Project["inserts"];
}

// quante battute ha la fila della canzone: almeno 16, al massimo 256
export function songSize(n: number) {
  return Math.min(MAX_SONG_BARS, Math.max(MIN_SONG_BARS, Math.ceil(Number.isFinite(n) ? n : 0)));
}

// Le automazioni di un tratto della canzone (copia e incolla nella Song con "+ Automazioni"): per ogni gruppo di corsie
// (filtro, volume, send, plugin) le corsie che hanno almeno un punto nelle battute lo…hi, tagliate a quei battiti.
export type AutoClip = Partial<Record<AutoGroup, Record<string, Lane>>> & { curves?: Curves }; // curve: battiti dall'inizio del tratto
const groupOf = (p: Project, g: AutoGroup) => p[g] as Record<string, Lane | undefined> | undefined;
export function copyAuto(p: Project, lo: number, hi: number): AutoClip {
  const out: AutoClip = {};
  for (const g of AUTO_GROUPS) {
    for (const [k, lane] of Object.entries(groupOf(p, g) ?? {})) {
      const part = (lane ?? []).slice(lo * AUTO_RES, (hi + 1) * AUTO_RES);
      while (part.length < (hi - lo + 1) * AUTO_RES) part.push(null);
      if (!part.some((v) => v !== null)) continue;
      (out[g] ??= {})[k] = part;
      for (const [i, c] of Object.entries(laneCurve(p, g, k) ?? {})) {
        const at = Number(i) - lo * AUTO_RES;
        if (at >= 0 && at < part.length) ((out.curves ??= {})[curveKey(g, k)] ??= {})[at] = c;
      }
    }
  }
  return out;
}
// toglie le curve dei battiti from…to-1 (di una corsia, o di tutte senza key)
function dropCurves(p: Project, from: number, to: number, key?: string) {
  for (const [ck, inner] of Object.entries(p.curves ?? {})) {
    if (key && ck !== key) continue;
    for (const i of Object.keys(inner)) if (Number(i) >= from && Number(i) < to) delete inner[Number(i)];
  }
}
// Scrive le corsie copiate dalla battuta "at" (al posto dei punti che c'erano, anche dove la copia è vuota); le altre
// corsie restano com'erano. La canzone deve essere già lunga abbastanza (resizeSong).
export function pasteAuto(p: Project, at: number, clip: AutoClip) {
  for (const g of AUTO_GROUPS) {
    for (const [k, part] of Object.entries(clip[g] ?? {})) {
      if (g === "plugAuto") {
        const x = parsePlugKey(k);
        if (!x || p.inserts[x.target][x.slot]?.type !== x.type) continue; // il plugin non c'è più in quello slot
      }
      if (g === "sendAuto" && !parseSendKey(k)) continue;
      if (!p[g]) (p as Record<AutoGroup, unknown>)[g] = {};
      const lanes = groupOf(p, g)!;
      const lane = lanes[k] ?? Array(p.song.length * AUTO_RES).fill(null);
      part.forEach((v, i) => {
        if (at * AUTO_RES + i < lane.length) lane[at * AUTO_RES + i] = v;
      });
      lanes[k] = lane;
      const ck = curveKey(g, k);
      dropCurves(p, at * AUTO_RES, at * AUTO_RES + part.length, ck);
      for (const [i, c] of Object.entries(clip.curves?.[ck] ?? {})) ((p.curves ??= {})[ck] ??= {})[at * AUTO_RES + Number(i)] = c;
    }
  }
  dropEmptyLanes(p);
}
// Svuota i punti di tutte le corsie nelle battute lo…hi
export function clearAuto(p: Project, lo: number, hi: number) {
  for (const g of AUTO_GROUPS) {
    for (const lane of Object.values(groupOf(p, g) ?? {})) {
      for (let i = lo * AUTO_RES; i < (hi + 1) * AUTO_RES && lane && i < lane.length; i++) lane[i] = null;
    }
  }
  dropCurves(p, lo * AUTO_RES, (hi + 1) * AUTO_RES);
  dropEmptyLanes(p);
}
function dropEmptyLanes(p: Project) {
  for (const g of AUTO_GROUPS) {
    const lanes = groupOf(p, g);
    if (!lanes) continue;
    for (const k of Object.keys(lanes)) if (!lanes[k]?.some((v) => v !== null)) delete lanes[k];
    if (g !== "automation" && g !== "volAuto" && !Object.keys(lanes).length) delete p[g];
  }
  normCurves(p.curves, p); // via le curve rimaste senza tratto
}

// Allunga o accorcia la fila della canzone (e le corsie di automazione con lei)
export function resizeSong(p: Project, bars: number) {
  const n = songSize(bars);
  const fitTo = <T,>(a: T[], len: number) => Array.from({ length: len }, (_, i) => (i < a.length ? a[i] : null)) as (T | null)[];
  const fit = <T,>(a: T[]) => fitTo(a, n * AUTO_RES); // le corsie: un punto per battito
  p.song = fitTo(p.song, n);
  for (const t of AUTO_TARGETS) {
    const lane = p.automation[t];
    if (!lane) continue;
    const l = fit(lane) as Lane;
    if (l.some((v) => v !== null)) p.automation[t] = l;
    else delete p.automation[t];
  }
  for (const t of MIX_TARGETS) {
    const lane = p.volAuto?.[t];
    if (!lane || !p.volAuto) continue;
    const l = fit(lane) as Lane;
    if (l.some((v) => v !== null)) p.volAuto[t] = l;
    else delete p.volAuto[t];
  }
  for (const lanes of [p.sendAuto, p.plugAuto] as (Record<string, Lane | undefined> | undefined)[]) {
    for (const k of Object.keys(lanes ?? {})) {
      const l = fit(lanes![k]!) as Lane;
      if (l.some((v) => v !== null)) lanes![k] = l;
      else delete lanes![k];
    }
  }
}

// le corsie di automazione: un valore (o null) per battito, dentro min…1; le corsie senza punti spariscono.
// "res" = punti per battuta della corsia che arriva: 1 nei progetti di prima del 16 dic (il punto della battuta
// diventa il punto del suo primo battito, quindi suonano uguali), AUTO_RES in quelli nuovi.
function cleanLanes<T extends string>(raw: unknown, targets: readonly T[], bars: number, min: number, res = AUTO_RES) {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const k = AUTO_RES / res;
  return Object.fromEntries(
    targets.flatMap((t) => {
      const lane = r[t];
      if (!Array.isArray(lane)) return [];
      const clean = Array.from({ length: bars * AUTO_RES }, (_, i) => {
        const v = i % k === 0 ? lane[i / k] : null;
        return typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(1, v)) : null;
      });
      return clean.some((v) => v !== null) ? [[t, clean]] : [];
    }),
  ) as Partial<Record<T, Lane>>;
}

// la durata della canzone in secondi (fino all'ultima battuta usata)
export function songSeconds(p: Project) {
  return (songLength(p) * STEPS * 60) / p.bpm / 4;
}

export function songLength(p: Project) {
  let last = 0;
  p.song.forEach((s, i) => s && (last = i + 1));
  // le clip audio allungano la canzone fino a dove finiscono (ma non oltre la fila)
  for (const c of p.clips ?? []) last = Math.max(last, Math.min(p.song.length, clipEndBar(c, p.bpm)));
  return Math.max(1, last);
}

// Il groove da cui parte un progetto nuovo: house classica, così si sente subito qualcosa.
export function starterProject(): Project {
  const bass: (number | null)[] = Array(STEPS).fill(null);
  bass[2] = 33;
  bass[6] = 33;
  bass[10] = 36;
  bass[14] = 40;
  return {
    version: 2,
    autoRes: AUTO_RES,
    bpm: 122,
    swing: 0.1,
    patterns: {
      ...(Object.fromEntries(SLOTS.map((s) => [s, emptyPattern()])) as Project["patterns"]),
      A: {
        drums: { kick: on(0, 4, 8, 12), clap: on(4, 12), hat: on(2, 6, 10, 14), openhat: on(), perc: on(), tom: on(), shaker: on() },
        bass,
        chords: [[{ root: 9, type: "min7" }], [], [], []],
        lead: emptyLead(),
        lead2: emptyLead(),
      },
    },
    song: ["A", "A", "A", "A", ...Array(MIN_SONG_BARS - 4).fill(null)],
    kit: "house",
    bassSound: { ...DEFAULT_BASS },
    chordSound: { ...DEFAULT_CHORDS },
    leadSound: { ...DEFAULT_LEAD },
    lead2Sound: { ...DEFAULT_LEAD2 },
    fx: {
      kick: { filter: 0, reverb: 0, delay: 0 },
      clap: { filter: 0, reverb: 0.22, delay: 0 },
      hat: { filter: 0, reverb: 0.04, delay: 0 },
      openhat: { filter: 0, reverb: 0.12, delay: 0 },
      perc: { filter: 0, reverb: 0.25, delay: 0.15 },
      tom: { filter: 0, reverb: 0.2, delay: 0 },
      shaker: { filter: 0, reverb: 0.1, delay: 0 },
      bass: { filter: 0, reverb: 0, delay: 0 },
      chords: { filter: 0, reverb: 0.3, delay: 0 },
      lead: { filter: 0, reverb: 0.18, delay: 0.5 },
      lead2: { filter: 0, reverb: 0.25, delay: 0.3 },
      ...(Object.fromEntries(SAMPLE_CHANNELS.map((c) => [c, { filter: 0, reverb: 0, delay: 0 }])) as Record<SampleCh, ChannelFx>),
      ...(Object.fromEntries(AUDIO_TRACKS.map((c) => [c, { filter: 0, reverb: 0, delay: 0 }])) as Record<AudioTrack, ChannelFx>),
    },
    masterFilter: 0,
    automation: {},
    volAuto: {},
    inserts: emptyInserts(),
    sidechain: true,
    mixer: {
      kick: { volume: 0.9, muted: false, out: "bus1" },
      clap: { volume: 0.6, muted: false, out: "bus1" },
      hat: { volume: 0.45, muted: false, out: "bus1" },
      openhat: { volume: 0.4, muted: false, out: "bus1" },
      perc: { volume: 0.5, muted: false, out: "bus1" },
      tom: { volume: 0.5, muted: false, out: "bus1" },
      shaker: { volume: 0.35, muted: false, out: "bus1" },
      bass: { volume: 0.7, muted: false, out: "master" },
      chords: { volume: 0.45, muted: false, out: "master" },
      lead: { volume: 0.5, muted: false, out: "master" },
      lead2: { volume: 0.45, muted: false, out: "master" },
      ...(Object.fromEntries(SAMPLE_CHANNELS.map((c) => [c, { volume: 0.7, muted: false, out: "master" }])) as Record<SampleCh, Channel>),
      ...(Object.fromEntries(AUDIO_TRACKS.map((c) => [c, { volume: 0.7, muted: false, out: "master" }])) as Record<AudioTrack, Channel>),
    },
    buses: { ...emptyBuses(), bus1: { ...emptyBuses().bus1, shown: true } },
  };
}

const outOf = (v: unknown): Out => (isBus(v) ? v : "master");
// i send di un canale: solo bus veri, quantità tra 0 e 1; quelli a zero spariscono
function cleanSends(raw: unknown): { sends?: Partial<Record<BusId, number>> } {
  if (!raw || typeof raw !== "object") return {};
  const out: Partial<Record<BusId, number>> = {};
  for (const b of BUS_IDS) {
    const v = (raw as Record<string, unknown>)[b];
    if (typeof v === "number" && Number.isFinite(v) && v > 0.005) out[b] = Math.round(Math.min(1, v) * 100) / 100;
  }
  return Object.keys(out).length ? { sends: out } : {};
}
// scrive un send (0 = lo toglie)
export function setSend(ch: Channel, b: BusId, v: number) {
  const x = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100;
  const next = { ...ch.sends };
  if (x > 0.005) next[b] = x;
  else delete next[b];
  if (Object.keys(next).length) ch.sends = next;
  else delete ch.sends;
}
const clamp = (v: unknown, lo: number, hi: number, d: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

const DEFAULT_BASS: BassSound = { wave: "sawtooth", cutoff: 700, length: "corta" };
const DEFAULT_CHORDS: ChordSound = { style: "pad", cutoff: 1800 };
const DEFAULT_LEAD: LeadSound = { wave: "sawtooth", cutoff: 2600, length: "corta" };
// il Lead 2 parte diverso dal primo: un pluck, per contromelodie e arpeggi sopra una lead piena
const DEFAULT_LEAD2: LeadSound = { wave: "pluck", cutoff: 3200, length: "corta" };

function normBass(raw: unknown, d = DEFAULT_BASS): BassSound {
  const r = (raw ?? {}) as Partial<BassSound>;
  return {
    wave: (r.wave as string) in BASS_WAVES ? (r.wave as Wave) : d.wave,
    cutoff: clamp(r.cutoff, 150, 4000, d.cutoff),
    length: r.length === "lunga" ? "lunga" : "corta",
  };
}
function normChords(raw: unknown, d = DEFAULT_CHORDS): ChordSound {
  const r = (raw ?? {}) as Partial<ChordSound>;
  return {
    style: (r.style as string) in CHORD_STYLES ? (r.style as ChordStyle) : d.style,
    cutoff: clamp(r.cutoff, 300, 8000, d.cutoff),
  };
}
function normLead(raw: unknown, d = DEFAULT_LEAD): LeadSound {
  const r = (raw ?? {}) as Partial<LeadSound>;
  return {
    wave: LEAD_WAVES.includes(r.wave as LeadWave) ? (r.wave as LeadWave) : d.wave,
    cutoff: clamp(r.cutoff, 300, 9000, d.cutoff),
    length: r.length === "lunga" ? "lunga" : "corta",
  };
}

function normalizePattern(raw: unknown): Pattern {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Pattern>;
  const bars: PatternBars = PATTERN_BARS.includes(r.bars as PatternBars) ? (r.bars as PatternBars) : 1;
  const n = STEPS * bars;
  const steps = (a: unknown) => Array.from({ length: n }, (_, i) => (Array.isArray(a) ? a[i] === true : false));
  // il suono proprio solo per gli strumenti che ce l'hanno: gli altri seguono il progetto
  const o = (r.sounds && typeof r.sounds === "object" ? r.sounds : {}) as Sounds;
  const sounds: Sounds = {
    ...(o.bass ? { bass: normBass(o.bass) } : {}),
    ...(o.chords ? { chords: normChords(o.chords) } : {}),
    ...(o.lead ? { lead: normLead(o.lead) } : {}),
    ...(o.lead2 ? { lead2: normLead(o.lead2, DEFAULT_LEAD2) } : {}),
  };
  const pat: Pattern = {
    drums: Object.fromEntries(DRUMS.map(({ id }) => [id, steps(r.drums?.[id])])) as Pattern["drums"],
    bass: notes(r.bass, BASS_LOW, BASS_HIGH, n),
    chords: Array.from({ length: BEATS * bars }, (_, i) => chordLayers(Array.isArray(r.chords) ? r.chords[i] : null)),
    lead: leadNotes(r.lead, n),
    lead2: leadNotes(r.lead2, n),
    ...(Object.keys(sounds).length ? { sounds } : {}),
    ...(bars > 1 ? { bars } : {}),
  };
  const smp = Object.fromEntries(
    SAMPLE_CHANNELS.map((c) => [c, steps(r.smp?.[c])] as const).filter(([, row]) => row.some(Boolean)),
  ) as Pattern["smp"];
  if (smp && Object.keys(smp).length) pat.smp = smp;
  // lunghezze: solo per note che esistono, intere, dentro la battuta e senza coprire la nota dopo
  const lens = r.len && typeof r.len === "object" ? (r.len as Record<string, unknown>) : {};
  for (let st = 0; st < n; st++) {
    const b = pat.bass[st];
    const bl = b === null ? undefined : lens[lenKey("bass", st, b)];
    if (b !== null && typeof bl === "number" && Number.isFinite(bl)) setNoteLen(pat, "bass", st, b, bl);
    for (const r of LEADS)
      for (const m of pat[r][st]) {
        const v = lens[lenKey(r, st, m)];
        if (typeof v === "number" && Number.isFinite(v)) setNoteLen(pat, r, st, m, v);
      }
  }
  // velocity: solo per colpi e note che ci sono
  const vels = r.vel && typeof r.vel === "object" ? (r.vel as Record<string, unknown>) : {};
  for (const [k, v] of Object.entries(vels)) if (typeof v === "number" && Number.isFinite(v) && velKeyLive(pat, k)) setVel(pat, k, v);
  return pat;
}

// il lead: per ogni step un elenco di note (i progetti di prima avevano una nota o null: diventa [nota] o [])
function leadNotes(a: unknown, n = STEPS): number[][] {
  return Array.from({ length: n }, (_, i) => {
    const v = Array.isArray(a) ? a[i] : null;
    const list = Array.isArray(v) ? v : v === null || v === undefined ? [] : [v];
    const ok = list.filter((n): n is number => typeof n === "number" && n >= LEAD_LOW && n <= LEAD_HIGH).map(Math.round);
    return [...new Set(ok)].sort((x, y) => x - y).slice(0, LEAD_VOICES);
  });
}

// una nota MIDI per step, dentro l'estensione dello strumento; tutto il resto diventa null
function notes(a: unknown, lo: number, hi: number, n = STEPS) {
  return Array.from({ length: n }, (_, i) => {
    const n = Array.isArray(a) ? a[i] : null;
    return typeof n === "number" && n >= lo && n <= hi ? Math.round(n) : null;
  });
}

// gli accordi di un battito (i progetti di prima ne avevano uno o null): niente doppioni, al massimo 3
function chordLayers(raw: unknown): Chord[] {
  const list = (Array.isArray(raw) ? raw : [raw]).map(normalizeChord).filter((c): c is Chord => c !== null);
  const seen = new Set<string>();
  return list.filter((c) => !seen.has(`${c.root}${c.type}`) && seen.add(`${c.root}${c.type}`)).slice(0, CHORD_LAYERS);
}

function normalizeChord(raw: unknown): Chord | null {
  const c = raw as Partial<Chord> | null;
  if (!c || !Number.isInteger(c.root) || (c.root as number) < 0 || (c.root as number) > 11) return null;
  return { root: c.root as number, type: CHORD_TYPES.includes(c.type as ChordType) ? (c.type as ChordType) : "min" };
}

// Legge un progetto dal database o dal browser: tutto ciò che manca o è strano torna al default.
// I progetti della versione 1 (una sola battuta: drums e bass in cima) diventano il pattern A.
export function normalize(raw: unknown): Project {
  const d = starterProject();
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Project> & Partial<Pattern>;
  if (Object.keys(r).length === 0) return d;
  const v1 = !r.patterns && (r.drums || r.bass);
  const patterns = Object.fromEntries(
    SLOTS.map((s) => [s, v1 ? (s === "A" ? normalizePattern(r) : emptyPattern()) : normalizePattern(r.patterns?.[s])]),
  ) as Project["patterns"];
  const song = v1
    ? d.song
    : Array.from({ length: songSize(Array.isArray(r.song) ? r.song.length : 0) }, (_, i) =>
        Array.isArray(r.song) && isSlot(r.song[i]) ? r.song[i] : null,
      );
  const res = r.autoRes === AUTO_RES ? AUTO_RES : 1; // senza autoRes: un punto per battuta (prima del 16 dic)
  const inserts = Object.fromEntries(
    MIX_TARGETS.map((t) => [t, Array.from({ length: INSERT_SLOTS }, (_, i) => normalizeSlot(r.inserts?.[t]?.[i]))]),
  ) as Project["inserts"];
  return normCurves(r.curves, fixBusRouting({
    version: 2,
    bpm: clamp(r.bpm, 60, 200, d.bpm),
    swing: clamp(r.swing, 0, 0.5, d.swing),
    patterns,
    song,
    kit: isKit(r.kit) ? r.kit : d.kit, // i progetti di prima suonano come prima: house
    bassSound: normBass(r.bassSound),
    chordSound: normChords(r.chordSound),
    leadSound: normLead(r.leadSound),
    lead2Sound: normLead(r.lead2Sound, DEFAULT_LEAD2),
    fx: Object.fromEntries(
      CHANNEL_IDS.map((id) => {
        const f = r.fx?.[id];
        // progetti di prima: il delay del lead stava in leadSound.delay (0–0.6)
        const oldLeadDelay = id === "lead" ? (r.leadSound as { delay?: unknown } | undefined)?.delay : undefined;
        const delayDefault = typeof oldLeadDelay === "number" ? oldLeadDelay / 0.6 : d.fx[id].delay;
        return [
          id,
          {
            filter: clamp(f?.filter, -1, 1, d.fx[id].filter),
            reverb: clamp(f?.reverb, 0, 1, d.fx[id].reverb),
            delay: clamp(f?.delay, 0, 1, delayDefault),
          },
        ];
      }),
    ) as Project["fx"],
    masterFilter: clamp(r.masterFilter, -1, 1, 0),
    automation: cleanLanes(r.automation, AUTO_TARGETS, song.length, -1, res),
    volAuto: cleanLanes(r.volAuto, MIX_TARGETS, song.length, 0, res),
    ...(Object.keys(cleanLanes(r.sendAuto, SEND_KEYS, song.length, 0, res)).length ? { sendAuto: cleanLanes(r.sendAuto, SEND_KEYS, song.length, 0, res) } : {}),
    autoRes: AUTO_RES,
    inserts,
    ...cleanPlugAuto(r.plugAuto, inserts, song.length, res),
    sidechain: typeof r.sidechain === "boolean" ? r.sidechain : d.sidechain,
    ...(normSc(r.sc) ? { sc: normSc(r.sc) } : {}),
    ...(normKey(r.key) ? { key: normKey(r.key) } : {}),
    ...(normEsercizio(r.esercizio) ? { esercizio: normEsercizio(r.esercizio) } : {}),
    ...(normSamples(r.samples) ? { samples: normSamples(r.samples) } : {}),
    ...(normClips(r.clips, song.length) ? { clips: normClips(r.clips, song.length) } : {}),
    mixer: Object.fromEntries(
      (Object.keys(d.mixer) as ChannelId[]).map((id) => [
        id,
        {
          volume: clamp(r.mixer?.[id]?.volume, 0, 1, d.mixer[id].volume),
          muted: r.mixer?.[id]?.muted === true,
          // i progetti di prima non hanno il routing: tutto al master, come suonavano. Tom e shaker, che prima non
          // c'erano, escono dove esce il kick (di solito il bus Drums)
          out: outOf(r.mixer?.[id]?.out ?? (NEW_DRUMS.includes(id as DrumId) && !r.mixer?.[id] ? r.mixer?.kick?.out : undefined)),
          ...cleanSends(r.mixer?.[id]?.sends),
        },
      ]),
    ) as Project["mixer"],
    buses: Object.fromEntries(
      BUS_IDS.map((b) => {
        const raw = r.buses?.[b];
        const def = emptyBuses()[b];
        const name = typeof raw?.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 16) : def.name;
        // un bus in cui entra qualche canale si vede sempre
        const used = CHANNEL_IDS.some((id) => r.mixer?.[id]?.out === b || Number(r.mixer?.[id]?.sends?.[b]) > 0.005);
        const out = isBus(raw?.out) && raw.out !== b ? { out: raw.out } : {};
        return [b, { name, volume: clamp(raw?.volume, 0, 1, def.volume), muted: raw?.muted === true, shown: raw?.shown === true || used, ...out }];
      }),
    ) as Project["buses"],
  }));
}

// Le curve valgono solo su un punto che ha un punto dopo di sé nella stessa corsia (gli altri tratti non ci sono più)
export function normCurves(raw: unknown, p: Project): Project {
  delete p.curves;
  if (!raw || typeof raw !== "object") return p;
  const out: Curves = {};
  for (const [key, inner] of Object.entries(raw as Record<string, unknown>)) {
    const [g, k] = key.split("|");
    if (!AUTO_GROUPS.includes(g as AutoGroup) || !k || !inner || typeof inner !== "object") continue;
    const lane = (p[g as AutoGroup] as Record<string, Lane | undefined> | undefined)?.[k];
    if (!lane) continue;
    for (const [i, v] of Object.entries(inner as Record<string, unknown>)) {
      const at = Number(i);
      if (!Number.isInteger(at) || lane[at] == null || !lane.slice(at + 1).some((x) => x !== null)) continue;
      if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) < 0.01) continue;
      (out[key] ??= {})[at] = Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100;
    }
  }
  if (Object.keys(out).length) p.curves = out;
  return p;
}

// il bus finale in cui finisce b seguendo le uscite (null = c'è un giro chiuso)
function busChain(buses: Project["buses"], b: BusId): BusId[] | null {
  const seen: BusId[] = [b];
  for (let x = buses[b].out; x; x = buses[x].out) {
    if (seen.includes(x)) return null;
    seen.push(x);
  }
  return seen;
}
// Bus dentro bus senza giri chiusi (A → B → A farebbe girare il suono all'infinito): un bus che chiude un giro torna al
// master; un bus che riceve un bus visibile si vede anche lui.
function fixBusRouting(p: Project): Project {
  for (const b of BUS_IDS) {
    if (p.buses[b].out && !busChain(p.buses, b)) delete p.buses[b].out;
  }
  for (const b of BUS_IDS) {
    const o = p.buses[b].out;
    if (!p.buses[b].shown) delete p.buses[b].out;
    else if (o) p.buses[o].shown = true;
  }
  return p;
}
// dove può uscire il bus b: il master o un bus visibile che non lo riporta indietro
export function busTargets(p: Project, b: BusId): BusId[] {
  return BUS_IDS.filter((x) => x !== b && p.buses[x].shown && !(busChain(p.buses, x) ?? [x]).includes(b));
}

// il routing del mixer in una riga: dove esce ogni canale e quali bus ci sono
function routingLine(p: Project) {
  const label = (id: ChannelId) => DRUMS.find((d) => d.id === id)?.label ?? { bass: "Bass", chords: "Accordi", lead: "Lead", lead2: "Lead 2" }[id as "bass"];
  const shown = BUS_IDS.filter((b) => p.buses[b].shown);
  if (!shown.length) return "Routing: tutti i canali vanno dritti al master (nessun bus).";
  const into = (b: BusId) => [
    ...CHANNEL_IDS.filter((id) => p.mixer[id].out === b).map(label),
    ...BUS_IDS.filter((x) => p.buses[x].shown && p.buses[x].out === b).map((x) => `bus ${x} "${p.buses[x].name}"`),
  ];
  const toMaster = CHANNEL_IDS.filter((id) => p.mixer[id].out === "master").map(label);
  const sendsTo = (b: BusId) =>
    CHANNEL_IDS.filter((id) => p.mixer[id].sends?.[b]).map((id) => `${label(id)} ${Math.round((p.mixer[id].sends?.[b] ?? 0) * 100)}%`);
  return `Routing (bus = gruppo del mixer, come in FL; il bus va al master, fader ${BUS_UNITY} = volume invariato): ${shown
    .map(
      (b) =>
        `${b} "${p.buses[b].name}" vol ${p.buses[b].volume.toFixed(2)}${p.buses[b].muted ? " MUTO" : ""}${p.buses[b].out ? ` (esce in ${p.buses[b].out})` : ""} ← ${into(b).join(", ") || "nessun canale"}${sendsTo(b).length ? `; send: ${sendsTo(b).join(", ")}` : ""}`,
    )
    .join("; ")}; dritti al master: ${toMaster.join(", ") || "nessuno"}.`;
}

// Il progetto in parole e griglie: è quello che legge il coach.
export function describe(p: Project, title: string, editing: Slot) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const ch = (id: ChannelId) => `vol ${pct(p.mixer[id].volume)}${p.mixer[id].muted ? ", MUTO" : ""}`;
  const lines = [
    `Progetto "${title}": ${p.bpm} BPM, swing ${pct(p.swing)}, sidechain ${p.sidechain ? `acceso (abbassa ${scOf(p).to.join(", ") || "nessun canale"} del ${Math.round(scOf(p).depth * 100)}%, risale in ${scOf(p).release} step)` : "spento"}.`,
    `Mixer: ${DRUMS.map(({ id, label }) => `${label} ${ch(id)}`).join("; ")}; Bass ${ch("bass")}; Accordi ${ch("chords")}; Lead ${ch("lead")}; Lead 2 ${ch("lead2")}${SAMPLE_CHANNELS.filter((c) => p.samples?.[c]).map((c) => `; ${c} ${ch(c)}`).join("")}${AUDIO_TRACKS.filter((t) => p.clips?.some((x) => x.track === t)).map((t) => `; ${t} ${ch(t)}`).join("")}.`,
    ...(p.clips
      ? [
          `Clip audio nella Song (registrazioni del producer sulle tracce aud1–aud4, suonano alla loro velocità solo in Song; tu non le senti e non le puoi scrivere, puoi consigliare dove metterle, tagli, volume ed effetti del canale): ${p.clips
            .map((c) => `"${c.nome}" su ${c.track}, battute ${c.bar + 1}–${clipEndBar(c, p.bpm)} (${clipSeconds(c).toFixed(1)} s${c.gain !== 1 ? `, volume clip ${Math.round(c.gain * 100)}%` : ""}${c.shift ? `, spostata di ${Math.round(c.shift * 1000)} ms` : ""}${c.fadeIn ? `, fade in ${c.fadeIn} s` : ""}${c.fadeOut ? `, fade out ${c.fadeOut} s` : ""}${c.orig ? `, intonata (forza ${c.tune ?? 0}%)` : ""})`)
            .join("; ")}.`,
        ]
      : []),
    ...(p.samples
      ? [
          `Canali Sample (suoni registrati o caricati dal producer, I miei sample; tu non li senti e non li puoi scrivere con gli strumenti, puoi solo consigliare su quali step accenderli nel Beat e come regolarli): ${SAMPLE_CHANNELS.filter((c) => p.samples?.[c])
            .map((c) => {
              const x = p.samples![c]!;
              const fine = x.end > 0 ? x.end : x.durata;
              const fit = x.fit ? `, adattato a ${x.fit} battiti con ${x.mode === "stretch" ? "stretch (stesso tono)" : "resample (cambia anche il tono)"}` : "";
              return `${c} = "${x.nome}" (${x.durata.toFixed(1)} s, suona da ${x.start.toFixed(2)} a ${fine.toFixed(2)} s${x.pitch ? `, tono ${x.pitch > 0 ? "+" : ""}${x.pitch}` : ""}${fit})`;
            })
            .join("; ")}.`,
        ]
      : []),
    `Kit di batteria: ${KITS[p.kit].label} (${KITS[p.kit].hint}).`,
    p.key
      ? `Tonalità: ${keyName(p.key)} (scelta dal producer: nel Roll le note della scala sono illuminate; scrivi melodie, bassline e accordi dentro la scala, a meno che non ti chieda altro).`
      : "Tonalità: non scelta (se scrivi note, sceglila tu con il campo tonalita e dillo).",
    routingLine(p),
    ...(p.esercizio
      ? [
          `Questo progetto è un ESERCIZIO dell'insegnante: "${p.esercizio.titolo}". Consegna: ${p.esercizio.consegna || "(nessun testo)"}. Aiuta lo studente a farlo da solo: spiega e dai indizi, non scrivere tu la soluzione nello studio a meno che non te lo chieda esplicitamente.`,
        ]
      : []),
    "Suoni dei synth: quelli qui sotto sono i suoni di base; un pattern con un suono proprio lo dice nella sua scheda.",
    `Accordi: suono ${CHORD_STYLES[p.chordSound.style].label} (${CHORD_STYLES[p.chordSound.style].hint}), filtro ${Math.round(p.chordSound.cutoff)} Hz.`,
    ...LEADS.map((r) => {
      const x = p[SOUND_KEY[r]];
      return `${LEAD_LABEL[r]}: suono ${LEAD_SOUNDS[x.wave].label} (${LEAD_SOUNDS[x.wave].hint}), filtro ${Math.round(x.cutoff)} Hz, note ${x.length === "lunga" ? "legate" : "corte"}.`;
    }),
    `Effetti (filtro DJ -1…1: negativo = passa-basso, positivo = passa-alto; riverbero e delay 0…1): ${CHANNEL_IDS.map(
      (id) => `${id} filtro ${p.fx[id].filter.toFixed(2)} (${filterLabel(p.fx[id].filter)}) rev ${p.fx[id].reverb.toFixed(2)} dly ${p.fx[id].delay.toFixed(2)}`,
    ).join("; ")}; master filtro ${p.masterFilter.toFixed(2)} (${filterLabel(p.masterFilter)}).`,
    `Basso: suono ${BASS_WAVES[p.bassSound.wave].label} (${BASS_WAVES[p.bassSound.wave].hint}), filtro ${Math.round(p.bassSound.cutoff)} Hz, note ${p.bassSound.length === "lunga" ? "lunghe (808)" : "corte"}.`,
    "Ogni pattern è una battuta da 16 step (1 step = 1/16; step 1, 5, 9, 13 sono i quarti), oppure 2 o 4 battute (32 o 64 step) se lo dice la sua scheda. x = colpo, . = vuoto. Nelle note, (4) = lunga 4 step; senza numero = uno step.",
    `Il producer sta modificando il pattern ${editing}.`,
  ];
  // i pattern vuoti in una riga sola: con 16 pattern il messaggio resta corto
  const empty = SLOTS.filter((s) => isEmptyPattern(p.patterns[s]));
  lines.push(`Pattern (16, da A a P). Vuoti: ${empty.length ? empty.join(" ") : "nessuno"}.`);
  for (const s of SLOTS) {
    const pat = p.patterns[s];
    if (isEmptyPattern(pat)) continue;
    lines.push(`Pattern ${s}${patBars(pat) > 1 ? ` (${patBars(pat)} battute: step 1–${patSteps(pat)}, battiti 1–${patBars(pat) * BEATS}; nella canzone occupa ${patBars(pat)} battute di fila)` : ""}:`);
    for (const { id, label } of DRUMS) lines.push(`  ${label.padEnd(9)} ${pat.drums[id].map((x) => (x ? "x" : ".")).join("")}`);
    for (const c of SAMPLE_CHANNELS) if (p.samples?.[c] && pat.smp?.[c]) lines.push(`  ${c.padEnd(9)} ${pat.smp[c]!.map((x) => (x ? "x" : ".")).join("")}`);
    const ln = (r: NoteInst, i: number, n: number) => (noteLen(pat, r, i, n) > 1 ? `(${noteLen(pat, r, i, n)})` : "");
    const notes = pat.bass.map((n, i) => (n === null ? null : `${i + 1}:${noteName(n)}${ln("bass", i, n)}`)).filter(Boolean);
    lines.push(`  Bass      ${notes.length ? notes.join(" ") : "nessuna nota"}`);
    lines.push(`  Accordi   ${pat.chords.map((c, b) => `battito ${b + 1}: ${c.length ? c.map(chordName).join(" + ") : "-"}`).join(", ")}`);
    for (const r of LEADS) {
      const line = pat[r]
        .map((n, i) => (n.length ? `${i + 1}:${n.map((m) => `${noteName(m)}${ln(r, i, m)}`).join("+")}` : null))
        .filter(Boolean);
      lines.push(`  ${LEAD_LABEL[r].padEnd(9)} ${line.length ? line.join(" ") : "nessuna nota"}`);
    }
    if (pat.vel) {
      const pc = (v: number) => `${Math.round(v * 100)}%`;
      const label = (k: string) =>
        k.replace(/^b(\d+)$/, (_, n) => `basso ${+n + 1}`).replace(/^l(\d+)$/, (_, n) => `lead ${+n + 1}`).replace(/^m(\d+)$/, (_, n) => `lead 2 ${+n + 1}`).replace(/^c(\d+)$/, (_, n) => `accordi battito ${+n + 1}`).replace(/^([a-z]+)(\d+)$/, (_, d, n) => `${d} ${+n + 1}`);
      lines.push(`  Velocity (normale ${pc(VEL_DEFAULT)}, accento 100%): ${Object.entries(pat.vel).map(([k, v]) => `${label(k)}=${pc(v)}`).join(", ")}`);
    }
    const own = pat.sounds;
    if (own) {
      const parts = [
        own.bass && `basso ${BASS_WAVES[own.bass.wave].label} (filtro ${Math.round(own.bass.cutoff)} Hz, ${own.bass.length})`,
        own.chords && `accordi ${CHORD_STYLES[own.chords.style].label} (filtro ${Math.round(own.chords.cutoff)} Hz)`,
        own.lead && `lead ${LEAD_SOUNDS[own.lead.wave].label} (filtro ${Math.round(own.lead.cutoff)} Hz, ${own.lead.length})`,
        own.lead2 && `lead 2 ${LEAD_SOUNDS[own.lead2.wave].label} (filtro ${Math.round(own.lead2.cutoff)} Hz, ${own.lead2.length})`,
      ].filter(Boolean);
      lines.push(`  Suono proprio di questo pattern: ${parts.join("; ")}`);
    }
  }
  // la canzone a righe da 16 battute (le pagine della playlist), più facile da leggere
  lines.push(
    `Canzone (${p.song.length} battute nella fila, usate fino alla ${songLength(p)}, ${Math.round(songSeconds(p))} s; - = vuota; massimo ${MAX_SONG_BARS}):`,
  );
  for (let i = 0; i < p.song.length; i += 16) {
    lines.push(`  battute ${i + 1}–${Math.min(i + 16, p.song.length)}: ${p.song.slice(i, i + 16).map((s) => s ?? "-").join(" ")}`);
  }
  const lanes = AUTO_TARGETS.filter((t) => p.automation[t]);
  lines.push(
    lanes.length
      ? `Automazioni del filtro (solo i punti, battuta=valore, battuta.battito=valore se non è sul primo battito; tra due punti il valore scorre dritto, o con la curva ~N scritta dopo il punto: ~+ lento poi di colpo, ~- veloce poi si assesta): ${lanes
          .map(
            (t) =>
              `${t}: ${(p.automation[t] as Lane)
                .flatMap((v, i) => (v === null ? [] : [`${autoPos(i)}=${v.toFixed(2)}${curveTag(p, "automation", t, i)}`]))
                .join(" ")}`,
          )
          .join("; ")}`
      : "Automazioni del filtro: nessuna.",
  );
  const vols = MIX_TARGETS.filter((t) => p.volAuto?.[t]);
  lines.push(
    vols.length
      ? `Automazioni del volume (fader 0–1; bus: ${BUS_UNITY} = invariato; master: 1 = normale): ${vols
          .map((t) => `${t}: ${(p.volAuto?.[t] as Lane).flatMap((v, i) => (v === null ? [] : [`${autoPos(i)}=${v.toFixed(2)}${curveTag(p, "volAuto", t, i)}`])).join(" ")}`)
          .join("; ")}`
      : "Automazioni del volume: nessuna.",
  );
  const sends = (Object.keys(p.sendAuto ?? {}) as SendKey[]).filter((k) => p.sendAuto?.[k]);
  if (sends.length)
    lines.push(
      `Automazioni dei send (0–1 come la manopola; canale.rev = send di riverbero, canale.dly = delay, canale.busN = send al bus): ${sends
        .map((k) => `${k}: ${(p.sendAuto?.[k] as Lane).flatMap((v, i) => (v === null ? [] : [`${autoPos(i)}=${v.toFixed(2)}${curveTag(p, "sendAuto", k, i)}`])).join(" ")}`)
        .join("; ")}`,
    );
  const plugs = (Object.keys(p.plugAuto ?? {}) as PlugKey[]).filter((k) => p.plugAuto?.[k] && parsePlugKey(k));
  if (plugs.length)
    lines.push(
      `Automazioni dei plugin (bersaglio:slot da 0:plugin:manopola; valori nell'unità della manopola): ${plugs
        .map((k) => {
          const q = parsePlugKey(k)!.param;
          return `${k}: ${(p.plugAuto?.[k] as Lane).flatMap((v, i) => (v === null ? [] : [`${autoPos(i)}=${q.format(fromUnit(q, v))}${curveTag(p, "plugAuto", k, i)}`])).join(" ")}`;
        })
        .join("; ")}`,
    );
  // i plugin negli slot (solo quelli pieni)
  const plugins = MIX_TARGETS.flatMap((t) =>
    p.inserts[t].flatMap((slot, i) =>
      slot
        ? [
            `${t} slot ${i + 1}: ${PLUGINS[slot.type].label}${slot.on ? "" : " (spento)"} ${pluginParams(slot.type)
              .map((q) => `${q.id} ${q.format(slot.params[q.id])}`)
              .join(", ")}`,
          ]
        : [],
    ),
  );
  lines.push(plugins.length ? `Plugin negli insert: ${plugins.join("; ")}` : "Plugin negli insert: nessuno.");
  return lines.join("\n");
}

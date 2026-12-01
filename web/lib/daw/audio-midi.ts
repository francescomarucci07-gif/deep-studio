// Audio → MIDI: canti o suoni una melodia e diventa note nel Roll. La trascrizione la fa Basic Pitch (Spotify,
// Apache-2.0), una piccola rete neurale che gira nel browser con TensorFlow.js: l'audio non esce mai dal computer.
// Qui: (1) transcribe() trasforma un file o una registrazione in note "sentite" (secondi, altezza, forza);
// (2) toRollNotes() le mette sulla griglia dello studio (sedicesimi, estensione dello strumento, basso mono, lead fino a
// LEAD_VOICES note per step, velocity dalla forza). Il pacchetto e il modello si caricano solo quando servono.
import { fold, OCTAVES } from "./keyboard";
import { LEAD_VOICES, STEPS } from "./project";

export type HeardNote = { start: number; dur: number; pitch: number; amp: number }; // secondi, MIDI, 0–1
export type RollNote = { s: number; n: number; len: number; vel: number };
export type AudioInst = "bass" | "lead" | "lead2";

const MODEL_URL = "/models/basic-pitch/model.json";
const RATE = 22050; // Basic Pitch vuole audio mono a 22,05 kHz
export const MAX_SECONDS = 20; // abbastanza per 4 battute anche a 60 BPM; oltre si taglia

// Dalle note sentite alle note del Roll. alignFirst: la prima nota cade sul primo step (chi canta raramente parte
// esattamente a tempo zero).
export function toRollNotes(heard: HeardNote[], bpm: number, inst: AudioInst, steps: number, alignFirst = true): RollNote[] {
  if (!heard.length) return [];
  const stepDur = 60 / bpm / (STEPS / 4);
  const t0 = alignFirst ? Math.min(...heard.map((h) => h.start)) : 0;
  const { low, high } = OCTAVES[inst];
  // prima le note più forti: se due cadono sullo stesso posto vince quella che si sente di più
  const sorted = [...heard].sort((a, b) => b.amp - a.amp);
  const out: RollNote[] = [];
  for (const h of sorted) {
    const s = Math.round((h.start - t0) / stepDur);
    if (s < 0 || s >= steps) continue;
    const n = fold(Math.round(h.pitch), low, high);
    const same = out.filter((x) => x.s === s);
    if (inst === "bass" ? same.length > 0 : same.length >= LEAD_VOICES || same.some((x) => x.n === n)) continue;
    const vel = Math.round(Math.min(1, Math.max(0.3, 0.3 + 0.7 * h.amp)) * 100) / 100;
    out.push({ s, n, len: Math.max(1, Math.round(h.dur / stepDur)), vel });
  }
  return out.sort((a, b) => a.s - b.s || a.n - b.n);
}

// File o registrazione → note sentite. onProgress: 0–1.
export async function transcribe(blob: Blob, onProgress: (p: number) => void): Promise<HeardNote[]> {
  const raw = await blob.arrayBuffer();
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(raw);
  } finally {
    void ctx.close();
  }
  // mono a 22,05 kHz, al massimo MAX_SECONDS
  const seconds = Math.min(decoded.duration, MAX_SECONDS);
  const off = new OfflineAudioContext(1, Math.ceil(seconds * RATE), RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const mono = await off.startRendering();

  const { BasicPitch, outputToNotesPoly, addPitchBendsToNoteEvents, noteFramesToTime } = await import("@spotify/basic-pitch");
  const frames: number[][] = [];
  const onsets: number[][] = [];
  const contours: number[][] = [];
  await new BasicPitch(MODEL_URL).evaluateModel(
    mono,
    (f, o, c) => {
      frames.push(...f);
      onsets.push(...o);
      contours.push(...c);
    },
    onProgress,
  );
  // soglie un po' più alte del normale: una voce o un solo strumento, meglio poche note giuste che tante sporche
  const notes = noteFramesToTime(addPitchBendsToNoteEvents(contours, outputToNotesPoly(frames, onsets, 0.5, 0.3, 5)));
  return notes.map((n) => ({ start: n.startTimeSeconds, dur: n.durationSeconds, pitch: n.pitchMidi, amp: n.amplitude }));
}

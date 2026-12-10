// Correzione dell'intonazione di una voce (un "autotune" semplice), tutta nel browser.
// 1. detectPitch: la nota cantata ogni ~6 ms, con YIN (lo stesso metodo dell'analisi Python), su una copia a 11 kHz.
// 2. tuneRatios: per ogni momento di quanto alzare o abbassare: verso la nota più vicina della scala del progetto,
//    con una Forza (quanto) e una Velocità (in quanto tempo: lenta = naturale, 0 = effetto "robot").
// 3. psola: sposta il tono senza cambiare la durata. Una voce è fatta di "giri" uguali (i periodi, come le vibrazioni di una
//    corda): li ritaglio uno per uno e li rimetto più vicini (tono più alto) o più lontani (più basso).
// Funziona su una voce sola (monofonica); su accordi, cori o rumori non trova la nota e lascia com'è.
import { MODES, type Key } from "./scale";

const DET_RATE = 11025; // la nota si trova su una copia a 11 kHz: 4 volte meno calcoli, la voce ci sta tutta
const DET_HOP = 64; // ~5,8 ms tra una misura e l'altra
const DET_WIN = 256; // finestra di confronto (~23 ms)
const F_MIN = 70;
const F_MAX = 1000;
const YIN_THRESHOLD = 0.15;
const VOICED_MAX = 0.3; // sopra: troppo "rumoroso" per essere una nota (una s, un respiro)
const SILENCE = 10 ** (-45 / 20);

export type PitchTrack = { f0: Float32Array; hop: number }; // f0 in Hz (0 = niente nota), hop in secondi

function downsample(x: Float32Array, rate: number): Float32Array {
  const step = rate / DET_RATE;
  // media mobile lunga quanto il passo: basta a togliere gli acuti che darebbero aliasing alla ricerca della nota
  const box = Math.max(1, Math.round(step));
  const n = Math.floor(x.length / step);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * step);
    let s = 0;
    for (let k = 0; k < box; k++) s += x[a + k] ?? 0;
    out[i] = s / box;
  }
  return out;
}

export function detectPitch(x: Float32Array, rate: number): PitchTrack {
  const y = downsample(x, rate);
  const tauMin = Math.floor(DET_RATE / F_MAX);
  const tauMax = Math.ceil(DET_RATE / F_MIN);
  const frames = Math.max(0, Math.floor((y.length - DET_WIN - tauMax) / DET_HOP) + 1);
  const f0 = new Float32Array(Math.max(frames, 0));
  const d = new Float32Array(tauMax + 1);
  for (let f = 0; f < frames; f++) {
    const s = f * DET_HOP;
    let e = 0;
    for (let j = 0; j < DET_WIN; j++) e += y[s + j] * y[s + j];
    if (Math.sqrt(e / DET_WIN) < SILENCE) continue;
    // differenza tra la finestra e la stessa spostata di tau, normalizzata (CMNDF): vale ~0 quando tau è un periodo
    let run = 0;
    d[0] = 1;
    for (let tau = 1; tau <= tauMax; tau++) {
      let sum = 0;
      for (let j = 0; j < DET_WIN; j++) {
        const v = y[s + j] - y[s + j + tau];
        sum += v * v;
      }
      run += sum;
      d[tau] = run > 0 ? (sum * tau) / run : 1;
    }
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (d[t] < YIN_THRESHOLD) {
        while (t + 1 <= tauMax && d[t + 1] < d[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau < 0) {
      let best = tauMin;
      for (let t = tauMin; t <= tauMax; t++) if (d[t] < d[best]) best = t;
      if (d[best] > VOICED_MAX) continue;
      tau = best;
    }
    // interpolazione parabolica: il periodo tra due campioni
    const a = d[tau - 1] ?? d[tau];
    const b = d[tau];
    const c = d[tau + 1] ?? d[tau];
    const den = a - 2 * b + c;
    const t = den !== 0 ? tau + (0.5 * (a - c)) / den : tau;
    f0[f] = DET_RATE / t;
  }
  return { f0, hop: DET_HOP / DET_RATE };
}

const midiOf = (f: number) => 69 + 12 * Math.log2(f / 440);

// la nota della scala più vicina (senza scala: il semitono più vicino)
export function nearestNote(midi: number, key?: Key): number {
  const base = Math.round(midi);
  if (!key) return base;
  const steps = MODES[key.mode].steps as readonly number[];
  let best = base;
  let dist = Infinity;
  for (let n = base - 2; n <= base + 2; n++) {
    if (!steps.includes((((n - key.root) % 12) + 12) % 12)) continue;
    if (Math.abs(n - midi) < dist) {
      dist = Math.abs(n - midi);
      best = n;
    }
  }
  return best;
}

export type TuneOptions = { key?: Key; strength: number; speedMs: number };

// per ogni misura, di quanto moltiplicare la frequenza (1 = lascia com'è)
export function tuneRatios(track: PitchTrack, o: TuneOptions): Float32Array {
  const n = track.f0.length;
  const out = new Float32Array(n).fill(1);
  // la Velocità è il tempo in cui la correzione arriva a ~2/3: un filtro lento lascia passare scivolate e vibrato
  const k = o.speedMs <= 0 ? 1 : 1 - Math.exp(-(track.hop * 1000) / o.speedMs);
  let target = -1;
  let corr = 0;
  for (let i = 0; i < n; i++) {
    const f = track.f0[i];
    let want = 0;
    if (f > 0) {
      const m = midiOf(f);
      // isteresi: resto sulla nota di prima finché non sono chiaramente più vicino a un'altra (niente sfarfallio a metà)
      const next = nearestNote(m, o.key);
      if (target < 0 || (next !== target && Math.abs(m - target) > Math.abs(m - next) + 0.2)) target = next;
      want = (target - m) * o.strength;
    } else target = -1;
    corr += (want - corr) * (f > 0 ? k : Math.min(1, k * 2));
    out[i] = 2 ** (corr / 12);
  }
  return out;
}

// quanto è intonata una voce: la distanza media (in cent) dalla nota più vicina della scala, sui momenti con una nota
export function intonation(track: PitchTrack, key?: Key): { cents: number; voiced: number } | null {
  let sum = 0;
  let n = 0;
  for (const f of track.f0) {
    if (f <= 0) continue;
    const m = midiOf(f);
    sum += Math.abs(m - nearestNote(m, key)) * 100;
    n++;
  }
  return n ? { cents: Math.round(sum / n), voiced: Math.round(n * track.hop * 10) / 10 } : null;
}

// PSOLA: rimette i periodi della voce più vicini o più lontani. La durata resta la stessa.
export function psola(x: Float32Array, rate: number, track: PitchTrack, ratios: Float32Array): Float32Array<ArrayBuffer> {
  const frameOf = (pos: number) => Math.min(track.f0.length - 1, Math.max(0, Math.floor(pos / rate / track.hop)));
  const unvoiced = Math.round(rate / 200); // senza nota: pezzi fissi di 5 ms, non spostati
  const periodAt = (pos: number) => {
    const f = track.f0.length ? track.f0[frameOf(pos)] : 0;
    return f > 0 ? rate / f : unvoiced;
  };
  // i segni di analisi: uno per periodo, sul picco dell'onda (così ogni pezzo inizia nello stesso punto del giro)
  const marks: number[] = [];
  let m = 0;
  while (m < x.length) {
    const P = periodAt(m);
    const voiced = P !== unvoiced;
    if (voiced) {
      const r = Math.round(P / 4);
      let best = m;
      for (let i = Math.max(0, m - r); i <= Math.min(x.length - 1, m + r); i++) if (x[i] > x[best]) best = i;
      if (marks.length && best <= marks[marks.length - 1]) best = marks[marks.length - 1] + 1;
      m = best;
    }
    marks.push(m);
    m += Math.max(1, Math.round(voiced ? periodAt(m) : unvoiced));
  }
  const y = new Float32Array(x.length);
  const ws = new Float32Array(x.length);
  let mi = 0;
  let t = marks[0] ?? 0;
  while (t < x.length) {
    while (mi + 1 < marks.length && Math.abs(marks[mi + 1] - t) <= Math.abs(marks[mi] - t)) mi++;
    const c = marks[mi];
    const P = Math.max(2, Math.round(periodAt(c)));
    for (let i = -P; i < P; i++) {
      const src = c + i;
      const dst = t + i;
      if (src < 0 || src >= x.length || dst < 0 || dst >= x.length) continue;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * i) / P);
      y[dst] += x[src] * w;
      ws[dst] += w;
    }
    const r = ratios.length ? ratios[frameOf(t)] : 1;
    t += Math.max(1, Math.round(P / r));
  }
  for (let i = 0; i < y.length; i++) if (ws[i] > 1e-3) y[i] /= ws[i];
  return y;
}

// tutto insieme: la voce intonata e quanto era stonata prima
export function tuneVoice(x: Float32Array, rate: number, o: TuneOptions) {
  const track = detectPitch(x, rate);
  const ratios = tuneRatios(track, o);
  return { data: psola(x, rate, track, ratios), prima: intonation(track, o.key) };
}

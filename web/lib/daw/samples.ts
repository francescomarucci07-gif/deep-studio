// I sample propri (ADR-0002, ADR-0003): prima di salvarli il browser li porta tutti allo stesso formato, mono 44,1 kHz,
// senza il silenzio all'inizio e alla fine, al massimo 5 minuti, in MP3 128 kbps (piano gratuito; il WAV sarà del piano
// Pro). File piccoli, uguali per tutti i browser, e il database controlla i limiti (migrazione 0015: 40 sample e 60 MB a
// persona). I WAV salvati prima restano e suonano come prima.
import { encodeMp3, MP3_KBPS } from "./mp3";

export const SAMPLE_RATE = 44100;
export const SAMPLE_MAX_SECONDS = 300;
export const SAMPLE_MAX_COUNT = 40;
export const SAMPLE_MAX_BYTES = 60 * 1024 * 1024;
const SILENCE = 10 ** (-48 / 20); // sotto -48 dB è silenzio (il fruscio di un microfono del telefono)
const MARGIN_S = 0.01; // 10 ms di respiro prima e dopo, per non tagliare l'attacco

// Toglie il silenzio all'inizio e alla fine; se è tutto silenzio restituisce un array vuoto.
export function trimSilence(data: Float32Array, rate = SAMPLE_RATE): Float32Array {
  let a = 0;
  while (a < data.length && Math.abs(data[a]) < SILENCE) a++;
  if (a === data.length) return new Float32Array(0);
  let b = data.length - 1;
  while (b > a && Math.abs(data[b]) < SILENCE) b--;
  const m = Math.round(MARGIN_S * rate);
  return data.slice(Math.max(0, a - m), Math.min(data.length, b + 1 + m));
}

// Toglie solo il silenzio alla fine (le registrazioni nella Song: l'inizio è allineato alla battuta e non si tocca)
export function trimEnd(data: Float32Array, rate = SAMPLE_RATE): Float32Array {
  let b = data.length - 1;
  while (b >= 0 && Math.abs(data[b]) < SILENCE) b--;
  if (b < 0) return new Float32Array(0);
  return data.slice(0, Math.min(data.length, b + 1 + Math.round(MARGIN_S * rate)));
}

// Cambia la frequenza di campionamento (la scheda audio può lavorare a 48 kHz, i sample sono a 44,1)
export async function toSampleRate(data: Float32Array, from: number, to = SAMPLE_RATE): Promise<Float32Array> {
  if (from === to || !data.length) return data;
  const src = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: from });
  src.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  const off = new OfflineAudioContext(1, Math.max(1, Math.round((data.length * to) / from)), to);
  const node = off.createBufferSource();
  node.buffer = src;
  node.connect(off.destination);
  node.start();
  return (await off.startRendering()).getChannelData(0);
}

// WAV PCM 16 bit mono
export function encodeWav16(data: Float32Array, rate = SAMPLE_RATE): ArrayBuffer {
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const text = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  out.setUint32(4, 36 + data.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); // PCM
  out.setUint16(22, 1, true); // mono
  out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  text(36, "data");
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) {
    const v = Math.max(-1, Math.min(1, data[i]));
    out.setInt16(44 + i * 2, Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), true);
  }
  return out.buffer;
}

export type PreparedSample = { file: Blob; ext: "mp3"; durata: number; bytes: number; data: Float32Array };

// Un file o una registrazione → il sample pronto da salvare (solo nel browser)
export async function prepareSample(blob: Blob): Promise<PreparedSample> {
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
  } finally {
    void ctx.close();
  }
  // mono a 44,1 kHz: l'OfflineAudioContext mescola i canali e cambia la frequenza per noi
  const frames = Math.ceil(Math.min(decoded.duration, SAMPLE_MAX_SECONDS + 5) * SAMPLE_RATE);
  const off = new OfflineAudioContext(1, Math.max(1, frames), SAMPLE_RATE);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const mono = (await off.startRendering()).getChannelData(0);
  const trimmed = trimSilence(mono).slice(0, SAMPLE_MAX_SECONDS * SAMPLE_RATE);
  if (!trimmed.length) throw new Error("silenzio");
  const file = await encodeMp3([trimmed], SAMPLE_RATE, MP3_KBPS);
  return { file, ext: "mp3", durata: trimmed.length / SAMPLE_RATE, bytes: file.size, data: trimmed };
}

// il peso di un file per le persone: "129 KB", "1,2 MB", "120 MB"
export function mb(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(bytes > 0 ? 1 : 0, Math.round(bytes / 1024))} KB`;
  const m = bytes / 1024 / 1024;
  return `${m < 10 ? m.toFixed(1).replace(".", ",") : Math.round(m)} MB`;
}

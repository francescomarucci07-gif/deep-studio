"use client";

// Scarica i sample usati da un progetto (una volta sola per file) e li mette in sample-buffers.ts. Il file si legge con
// un URL firmato di un minuto: il bucket "samples" è privato e ognuno vede solo i suoi (migrazione 0013).
import { createClient } from "@/lib/supabase/client";
import { samplePlayback, stretchKey, type Project } from "./project";
import { PUBLIC_BUCKET } from "./share-samples";
import { isMp3, trimMp3 } from "./mp3";
import { wsola } from "./stretch";
import { sampleBuffer, setSampleBuffer, setStretchedBuffer, stretchedBuffer } from "./sample-buffers";

const pending = new Map<string, Promise<AudioBuffer | null>>();
let decoder: OfflineAudioContext | null = null;

// pub: la copia pubblica del link (share-samples.ts), per chi non può leggere l'originale (chi ascolta un link, lo
// studente che ha copiato un esercizio)
export function loadSample(path: string, pub?: string): Promise<AudioBuffer | null> {
  const have = sampleBuffer(path);
  if (have) return Promise.resolve(have);
  let p = pending.get(path);
  if (!p) {
    p = (async () => {
      const db = createClient();
      const { data } = await db.storage.from("samples").createSignedUrl(path, 60);
      let res = data ? await fetch(data.signedUrl) : null;
      if ((!res || !res.ok) && pub) res = await fetch(db.storage.from(PUBLIC_BUCKET).getPublicUrl(pub).data.publicUrl);
      if (!res || !res.ok) return null;
      decoder ??= new OfflineAudioContext(1, 1, 44100);
      const raw = await decoder.decodeAudioData(await res.arrayBuffer());
      const buf = isMp3(path) ? await trimMp3(raw) : raw; // senza il silenzio nascosto dell'MP3: il colpo resta a tempo
      setSampleBuffer(path, buf);
      return buf;
    })().catch(() => null);
    pending.set(path, p);
    // se non è andato, la prossima volta si riprova
    void p.then((b) => b || pending.delete(path));
  }
  return p;
}

// tutti i sample del progetto: quanti mancano (cancellati o non raggiungibili). Prepara anche i pezzi da allungare con
// lo stretch, così il motore li trova pronti.
export async function loadProjectSamples(p: Project): Promise<number> {
  const list = [...Object.values(p.samples ?? {}), ...(p.clips ?? [])];
  const got = await Promise.all([...new Set(list.map((s) => s.path))].map((path) => loadSample(path, list.find((s) => s.path === path && s.pub)?.pub)));
  prepareStretches(p);
  return got.filter((b) => !b).length;
}

// Lo stretch (WSOLA, stretch.ts) del pezzo tagliato di ogni sample in modalità stretch, una volta per impostazione.
export function prepareStretches(p: Project) {
  for (const s of Object.values(p.samples ?? {})) {
    const { stretch } = samplePlayback(s, p.bpm);
    if (stretch === 1) continue;
    const key = stretchKey(s, stretch);
    const src = sampleBuffer(s.path);
    if (!src || stretchedBuffer(key)) continue;
    const a = Math.floor(Math.min(s.start, src.duration) * src.sampleRate);
    const b = Math.floor((s.end > s.start ? Math.min(s.end, src.duration) : src.duration) * src.sampleRate);
    const out = wsola(src.getChannelData(0).subarray(a, b), stretch, src.sampleRate);
    const buf = new AudioBuffer({ length: out.length, sampleRate: src.sampleRate, numberOfChannels: 1 });
    buf.copyToChannel(out as Float32Array<ArrayBuffer>, 0);
    setStretchedBuffer(key, buf);
  }
}

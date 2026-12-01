"use client";

// Scarica i sample usati da un progetto (una volta sola per file) e li mette in sample-buffers.ts. Il file si legge con
// un URL firmato di un minuto: il bucket "samples" è privato e ognuno vede solo i suoi (migrazione 0013).
import { createClient } from "@/lib/supabase/client";
import type { Project } from "./project";
import { sampleBuffer, setSampleBuffer } from "./sample-buffers";

const pending = new Map<string, Promise<AudioBuffer | null>>();
let decoder: OfflineAudioContext | null = null;

export function loadSample(path: string): Promise<AudioBuffer | null> {
  const have = sampleBuffer(path);
  if (have) return Promise.resolve(have);
  let p = pending.get(path);
  if (!p) {
    p = (async () => {
      const { data, error } = await createClient().storage.from("samples").createSignedUrl(path, 60);
      if (error || !data) return null;
      const res = await fetch(data.signedUrl);
      if (!res.ok) return null;
      decoder ??= new OfflineAudioContext(1, 1, 44100);
      const buf = await decoder.decodeAudioData(await res.arrayBuffer());
      setSampleBuffer(path, buf);
      return buf;
    })().catch(() => null);
    pending.set(path, p);
    // se non è andato, la prossima volta si riprova
    void p.then((b) => b || pending.delete(path));
  }
  return p;
}

// tutti i sample del progetto: quanti mancano (cancellati o non raggiungibili)
export async function loadProjectSamples(p: Project): Promise<number> {
  const list = Object.values(p.samples ?? {});
  const got = await Promise.all(list.map((s) => loadSample(s.path)));
  return got.filter((b) => !b).length;
}

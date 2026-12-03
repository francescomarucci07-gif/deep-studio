"use client";

// I sample nei link di ascolto e negli esercizi (migrazione 0014). I sample sono privati: quando condividi, copio quelli
// usati dal progetto nel bucket pubblico "samples-pubblici", nella cartella con il codice del link (<codice>/smp1.mp3, o .wav
// per i sample salvati in WAV), e
// scrivo nella fotografia dove trovarli (samples.smpN.pub). Chi ha il link li sente; togliere il link cancella le copie.
import type { SupabaseClient } from "@supabase/supabase-js";
import { SAMPLE_CHANNELS, type Project } from "./project";

export const PUBLIC_BUCKET = "samples-pubblici";

// copia i sample del progetto nella cartella del link; restituisce la fotografia con i percorsi pubblici
export async function shareSamples(db: SupabaseClient, codice: string, p: Project): Promise<Project> {
  if (!p.samples) return p;
  const pub = db.storage.from(PUBLIC_BUCKET);
  const samples = { ...p.samples };
  // via le copie di prima (un sample tolto dal progetto non deve restare nel link)
  await pub.remove(oldCopies(codice));
  for (const c of SAMPLE_CHANNELS) {
    const s = samples[c];
    if (!s) continue;
    const to = `${codice}/${c}.${s.path.endsWith(".mp3") ? "mp3" : "wav"}`;
    const { error } = await db.storage.from("samples").copy(s.path, to, { destinationBucket: PUBLIC_BUCKET });
    // non è mio (per esempio il progetto copiato da un esercizio): resta senza copia, nel link quel canale è muto
    if (error) {
      const rest = { ...s };
      delete rest.pub;
      samples[c] = rest;
    } else samples[c] = { ...s, pub: to };
  }
  return { ...p, samples };
}

export async function unshareSamples(db: SupabaseClient, codice: string) {
  await db.storage.from(PUBLIC_BUCKET).remove(oldCopies(codice));
}
const oldCopies = (codice: string) => SAMPLE_CHANNELS.flatMap((c) => [`${codice}/${c}.wav`, `${codice}/${c}.mp3`]);

"use client";

// I sample e le clip audio nei link di ascolto e negli esercizi (migrazione 0014). Le registrazioni sono private: quando
// condividi, copio quelle usate dal progetto nel bucket pubblico "samples-pubblici", nella cartella con il codice del link
// (<codice>/smp1.mp3 per i canali Sample, <codice>/clip-<id>.mp3 per le clip della Song; .wav per quelle salvate in WAV), e
// scrivo nella fotografia dove trovarle (campo pub). Chi ha il link le sente; togliere il link cancella le copie.
import type { SupabaseClient } from "@supabase/supabase-js";
import { SAMPLE_CHANNELS, type Project } from "./project";

export const PUBLIC_BUCKET = "samples-pubblici";
const noPub = <T extends { pub?: string }>(x: T): T => {
  const y = { ...x };
  delete y.pub;
  return y;
};
const ext = (path: string) => (path.endsWith(".mp3") ? "mp3" : "wav");

// copia sample e clip del progetto nella cartella del link; restituisce la fotografia con i percorsi pubblici
// keep: se un sample non è mio (nella copia di un esercizio sono dell'insegnante) tengo la sua copia pubblica, se c'è
export async function shareSamples(db: SupabaseClient, codice: string, p: Project, opts: { keep?: boolean } = {}): Promise<Project> {
  if (!p.samples && !p.clips?.length) return p;
  // via le copie di prima (un sample o una clip tolti dal progetto non devono restare nel link)
  await unshareSamples(db, codice);
  // false = non è mio (per esempio il progetto copiato da un esercizio): resta senza copia, nel link è muto
  const copy = async (from: string, to: string) =>
    !(await db.storage.from("samples").copy(from, to, { destinationBucket: PUBLIC_BUCKET })).error;
  const out = { ...p };
  if (p.samples) {
    const samples = { ...p.samples };
    for (const c of SAMPLE_CHANNELS) {
      const s = samples[c];
      if (!s) continue;
      const to = `${codice}/${c}.${ext(s.path)}`;
      samples[c] = (await copy(s.path, to)) ? { ...s, pub: to } : opts.keep && s.pub ? s : noPub(s);
    }
    out.samples = samples;
  }
  if (p.clips?.length) {
    // più clip della stessa registrazione = una copia sola
    const done = new Map<string, string | null>();
    const clips = [];
    for (const c of p.clips) {
      if (!done.has(c.path)) {
        const to = `${codice}/clip-${c.id}.${ext(c.path)}`;
        done.set(c.path, (await copy(c.path, to)) ? to : null);
      }
      const to = done.get(c.path);
      clips.push(to ? { ...c, pub: to } : opts.keep && c.pub ? c : noPub(c));
    }
    out.clips = clips;
  }
  return out;
}

// cancella tutto quello che c'è nella cartella del link (la policy lascia elencare solo a chi possiede il link)
export async function unshareSamples(db: SupabaseClient, codice: string) {
  const pub = db.storage.from(PUBLIC_BUCKET);
  const { data } = await pub.list(codice, { limit: 100 });
  const names = new Set([...SAMPLE_CHANNELS.flatMap((c) => [`${c}.wav`, `${c}.mp3`]), ...(data ?? []).map((f) => f.name)]);
  await pub.remove([...names].map((n) => `${codice}/${n}`));
}

// Le cartelle pubbliche che resterebbero senza padrone: quelle delle consegne di un esercizio (le può cancellare
// l'insegnante, migrazione 0018). Da chiamare prima di togliere l'esercizio.
export async function unshareConsegne(db: SupabaseClient, esercizioId: string) {
  const { data } = await db.rpc("consegne_esercizio", { p_esercizio: esercizioId }).select("codice");
  for (const c of (data ?? []) as { codice: string }[]) await unshareSamples(db, c.codice);
}

// Prima di cancellare un progetto: le copie dei file del suo link di ascolto, del suo esercizio (con le consegne degli
// studenti) e della sua consegna, se è la copia di un esercizio. Le righe se ne vanno da sole (cascade); i file no.
export async function cleanProjectFiles(db: SupabaseClient, projectId: string) {
  const [ascolti, esercizi, consegne] = await Promise.all([
    db.from("ascolti").select("codice").eq("project_id", projectId),
    db.from("esercizi").select("id, codice").eq("project_id", projectId),
    db.from("consegne").select("codice").eq("project_id", projectId),
  ]);
  for (const e of (esercizi.data ?? []) as { id: string; codice: string }[]) {
    await unshareConsegne(db, e.id);
    await unshareSamples(db, e.codice);
  }
  for (const r of [...((ascolti.data ?? []) as { codice: string }[]), ...((consegne.data ?? []) as { codice: string }[])]) {
    await unshareSamples(db, r.codice);
  }
}

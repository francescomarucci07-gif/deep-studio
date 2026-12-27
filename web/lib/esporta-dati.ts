// "Scarica i miei dati" (Il tuo studio, sezione Il tuo account): tutto quello che l'utente ha in Deep Studio in uno zip,
// in formati che si aprono ovunque (JSON e i file audio dei sample). Legge con il login dell'utente: la RLS dà solo le
// sue righe, ma ogni query filtra anche per owner_id: un admin vede tutte le segnalazioni, e nello zip devono finire solo le
// sue. I WAV dei mix caricati per l'analisi restano fuori (fino a 100 MB l'uno, li ha già, e si cancellano dopo 30
// giorni): il LEGGIMI lo dice.
import type { SupabaseClient } from "@supabase/supabase-js";
import { storeZip } from "@/lib/daw/zip";

type Riga = Record<string, unknown>;
type File = { name: string; data: Uint8Array };

// un nome di file che va bene su Windows, Mac e telefono, senza doppioni nella stessa cartella
export function nomeFile(titolo: string, usati: Set<string>, ext = "") {
  const base =
    titolo
      .normalize("NFKC")
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/^\.+/, "")
      .slice(0, 60) || "senza nome";
  let nome = base + ext;
  for (let n = 2; usati.has(nome.toLowerCase()); n++) nome = `${base} (${n})${ext}`;
  usati.add(nome.toLowerCase());
  return nome;
}

// una riga senza alcune colonne (owner_id è sempre l'utente stesso, path e project_id li sostituisco con nomi leggibili)
const senza = (r: Riga, ...chiavi: string[]) => Object.fromEntries(Object.entries(r).filter(([k]) => !chiavi.includes(k)));
const senzaOwner = (rows: Riga[]) => rows.map((r) => senza(r, "owner_id"));

const LEGGIMI = `I tuoi dati di Deep Studio

account.json            email, data di iscrizione e profilo
progetti/               un file per progetto: il progetto completo (pattern, canzone, suoni, mixer, effetti,
                        automazioni), nello stesso formato che usa lo studio
cronologia/             le versioni salvate di ogni progetto (Versioni nello studio)
chat-del-coach.json     le conversazioni con il coach, divise per progetto, con i token e il costo di ogni risposta
sample/                 i tuoi sample e le registrazioni (MP3 o WAV), con sample.json (nome, durata, data)
link-di-ascolto.json    i link di ascolto che hai creato
esercizi.json           gli esercizi che hai creato (titolo, consegna, copie)
consegne-mandate.json   le consegne che hai mandato a un insegnante, con la sua risposta
segnalazioni.json       i problemi che hai segnalato
mix-e-analisi.json      i mix caricati da FL Studio: tracce, versioni, file, analisi e note del coach.
                        I file audio dei mix non ci sono: li hai già sul tuo computer, e il server li cancella
                        30 giorni dopo il caricamento.

I file .json si aprono con qualsiasi editor di testo.
`;

export async function exportData(db: SupabaseClient, me: string, step: (testo: string) => void = () => {}): Promise<Blob> {
  const enc = new TextEncoder();
  const json = (v: unknown) => enc.encode(JSON.stringify(v, null, 2));
  const files: File[] = [{ name: "LEGGIMI.txt", data: enc.encode(LEGGIMI) }];
  const leggi = async (q: PromiseLike<{ data: unknown; error: { message: string } | null }>, cosa: string) => {
    const { data, error } = await q;
    if (error) throw new Error(`Non riesco a leggere ${cosa}: ${error.message}`);
    return (data ?? []) as Riga[];
  };

  step("Leggo l'account e i progetti…");
  const { data: auth } = await db.auth.getUser();
  const profilo = await leggi(db.from("profiles").select("*").eq("id", me), "il profilo");
  files.push({ name: "account.json", data: json({ email: auth.user?.email ?? null, iscritto: auth.user?.created_at ?? null, profilo: profilo[0] ?? null }) });

  const progetti = await leggi(db.from("projects").select("id, title, bpm, data, created_at, updated_at").eq("owner_id", me).order("created_at"), "i progetti");
  const titoli = new Map<string, string>();
  const usati = new Set<string>();
  for (const p of progetti) {
    const nome = nomeFile(String(p.title ?? ""), usati);
    titoli.set(String(p.id), nome);
    files.push({ name: `progetti/${nome}.json`, data: json(p) });
  }

  step("Leggo la cronologia…");
  const versioni = await leggi(db.from("project_versions").select("project_id, title, label, data, created_at").eq("owner_id", me).order("created_at"), "la cronologia");
  for (const [id, nome] of titoli) {
    const sue = versioni.filter((v) => v.project_id === id).map((v) => senza(v, "project_id"));
    if (sue.length) files.push({ name: `cronologia/${nome}.json`, data: json(sue) });
  }

  step("Leggo la chat del coach…");
  const chat = await leggi(db.from("coach_messages").select("project_id, version_id, role, content, model, tokens_in, tokens_out, cost_usd, created_at").eq("owner_id", me).order("created_at"), "la chat del coach");
  const perProgetto: Record<string, Riga[]> = {};
  for (const { project_id, ...m } of chat) {
    const k = project_id ? (titoli.get(String(project_id)) ?? String(project_id)) : "mix caricati";
    (perProgetto[k] ??= []).push(m);
  }
  files.push({ name: "chat-del-coach.json", data: json(perProgetto) });

  step("Leggo link, esercizi, consegne e segnalazioni…");
  const conProgetto = (rows: Riga[]) => rows.map((r) => ({ ...r, progetto: titoli.get(String(r.project_id)) ?? null }));
  files.push({ name: "link-di-ascolto.json", data: json(conProgetto(senzaOwner(await leggi(db.from("ascolti").select("project_id, codice, title, ascolti, created_at, updated_at").eq("owner_id", me), "i link")))) });
  files.push({ name: "esercizi.json", data: json(conProgetto(senzaOwner(await leggi(db.from("esercizi").select("project_id, codice, title, consegna, copie, created_at, updated_at").eq("owner_id", me), "gli esercizi")))) });
  files.push({ name: "consegne-mandate.json", data: json(conProgetto(senzaOwner(await leggi(db.from("consegne").select("project_id, codice, nome, messaggio, risposta, risposta_at, created_at, updated_at").eq("owner_id", me), "le consegne")))) });
  files.push({ name: "segnalazioni.json", data: json(conProgetto(senzaOwner(await leggi(db.from("segnalazioni").select("project_id, message, view, info, created_at, risolta_at").eq("owner_id", me), "le segnalazioni")))) });

  step("Leggo i mix caricati e le analisi…");
  files.push({
    name: "mix-e-analisi.json",
    data: json({
      tracce: senzaOwner(await leggi(db.from("tracks").select("*, track_versions(*, uploads(*))").eq("owner_id", me), "le tracce")),
      analisi: senzaOwner(await leggi(db.from("analyses").select("*").eq("owner_id", me), "le analisi")),
      note_del_coach: senzaOwner(await leggi(db.from("coach_reports").select("*, notes(*)").eq("owner_id", me), "le note del coach")),
    }),
  });

  const samples = await leggi(db.from("samples").select("nome, durata, bytes, path, created_at").eq("owner_id", me).order("created_at"), "i sample");
  const nomiSample = new Set<string>();
  const elenco: Riga[] = [];
  for (const [i, s] of samples.entries()) {
    step(`Scarico i sample (${i + 1} di ${samples.length})…`);
    const path = String(s.path);
    const ext = path.slice(path.lastIndexOf("."));
    const file = nomeFile(String(s.nome ?? ""), nomiSample, ext);
    const { data, error } = await db.storage.from("samples").download(path);
    if (error || !data) throw new Error(`Non riesco a scaricare il sample "${s.nome}": ${error?.message ?? "vuoto"}`);
    files.push({ name: `sample/${file}`, data: new Uint8Array(await data.arrayBuffer()) });
    elenco.push({ ...senza(s, "path"), file });
  }
  files.push({ name: "sample/sample.json", data: json(elenco) });

  step("Preparo lo zip…");
  return storeZip(files);
}

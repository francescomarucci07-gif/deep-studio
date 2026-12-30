"use client";

// "Manda all'insegnante" (migrazione 0016, docs/ADR-0004-consegne.md): lo studente manda una fotografia della sua copia
// dell'esercizio, con un nome e un messaggio. L'insegnante la ascolta in I miei esercizi; il progetto vivo resta privato.
// "Aggiorna" rifà la fotografia, "Ritira" la toglie (e con lei le copie dei sample): è il modo di togliere il consenso.
import { useEffect, useState } from "react";
import type { Project } from "@/lib/daw/project";
import { shareSamples, unshareSamples } from "@/lib/daw/share-samples";
import { createClient } from "@/lib/supabase/client";
import { useDialogo } from "@/components/useDialogo";

export type ConsegnaRow = { codice: string; nome: string; messaggio: string; updated_at: string; risposta?: string; risposta_at?: string | null };
// la risposta dell'insegnante (migrazione 0017) si legge, non si scrive: la scrive solo consegna_rispondi
const COLS = "codice, nome, messaggio, updated_at, risposta, risposta_at";
const NOME_KEY = "ds-consegna-nome";
export const CONSEGNA_NOME_MAX = 60;
export const CONSEGNA_MSG_MAX = 500;

const one = <T,>(d: unknown) => ((Array.isArray(d) ? d[0] : d) as T | null) ?? null;
const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// la consegna già mandata di questo progetto (null = nessuna)
export async function loadConsegna(projectId: string): Promise<ConsegnaRow | null> {
  const { data } = await createClient().from("consegne").select(COLS).eq("project_id", projectId).maybeSingle();
  return one<ConsegnaRow>(data);
}

export function MandaConsegna({
  projectId,
  esercizioId,
  titolo,
  row,
  getProject,
  onDone,
  onClose,
}: {
  projectId: string;
  esercizioId: string;
  titolo: string;
  row: ConsegnaRow | null;
  getProject: () => Project;
  onDone: (row: ConsegnaRow | null) => void;
  onClose: () => void;
}) {
  const dlg = useDialogo();
  const [nome, setNome] = useState(row?.nome ?? "");
  const [messaggio, setMessaggio] = useState(row?.messaggio ?? "");
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const [fatto, setFatto] = useState("");

  useEffect(() => {
    if (!row) {
      try {
        setNome(localStorage.getItem(NOME_KEY) ?? "");
      } catch {
        // niente storage: il nome si scrive ogni volta
      }
    }
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [row, onClose]);

  const fai = async (azione: "manda" | "ritira") => {
    setLavoro(true);
    setErrore("");
    setFatto("");
    const client = createClient();
    const db = client.from("consegne");
    const n = nome.trim().slice(0, CONSEGNA_NOME_MAX);
    const m = messaggio.trim().slice(0, CONSEGNA_MSG_MAX);
    try {
      localStorage.setItem(NOME_KEY, n);
    } catch {
      // pazienza
    }
    let res;
    if (azione === "ritira") {
      if (row) await unshareSamples(client, row.codice);
      res = await db.delete().eq("project_id", projectId);
    } else if (row) {
      // keep: i sample dell'insegnante (copiati dall'esercizio) non sono miei, ma la loro copia pubblica c'è già
      const data = await shareSamples(client, row.codice, getProject(), { keep: true });
      res = await db.update({ nome: n, messaggio: m, data, updated_at: new Date().toISOString() }).eq("project_id", projectId).select(COLS).single();
    } else {
      const p = getProject();
      res = await db.insert({ esercizio_id: esercizioId, project_id: projectId, nome: n, messaggio: m, data: p }).select(COLS).single();
      const nuova = res.error ? null : one<ConsegnaRow>(res.data);
      // prima la riga (il codice della cartella), poi le copie dei sample e delle registrazioni
      if (nuova && (p.samples || p.clips?.length)) {
        res = await db.update({ data: await shareSamples(client, nuova.codice, p, { keep: true }) }).eq("project_id", projectId).select(COLS).single();
      }
    }
    setLavoro(false);
    if (res.error) {
      setErrore(`Non ci sono riuscito: ${res.error.message}`);
      return;
    }
    const r = azione === "ritira" ? null : one<ConsegnaRow>(res.data);
    setFatto(azione === "ritira" ? "Ritirata: l'insegnante non la vede più." : row ? "Aggiornata." : "Mandata!");
    onDone(r);
  };

  return (
    <div className="ds-report-back" onClick={onClose}>
      <div className="ds-report" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="ds-consegna-title" onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id="ds-consegna-title" className="ds-tour-title">
            Manda all&apos;insegnante
          </h2>
          <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="ds-tour-text">
          {row
            ? `Hai mandato il tuo lavoro su "${titolo}" il ${quando(row.updated_at)}. Se l'hai cambiato, aggiornalo: l'insegnante sentirà la versione nuova.`
            : `L'insegnante di "${titolo}" riceve una fotografia del progetto com'è adesso, con il nome e il messaggio che scrivi qui, e la può ascoltare.`}
        </p>
        <p className="ds-meta">
          Non vede la tua email né gli altri tuoi progetti, e non può cambiare il tuo. Vede le tue registrazioni e i tuoi sample usati qui. Puoi ritirarla quando vuoi.
        </p>
        <label className="ds-label" htmlFor="ds-consegna-nome">
          Il tuo nome
        </label>
        <input
          id="ds-consegna-nome"
          className="ds-rename-input"
          value={nome}
          maxLength={CONSEGNA_NOME_MAX}
          placeholder="Come ti chiama l'insegnante"
          onChange={(e) => setNome(e.target.value)}
        />
        <label className="ds-label" htmlFor="ds-consegna-msg">
          Messaggio (se vuoi)
        </label>
        <textarea
          id="ds-consegna-msg"
          className="ds-report-text"
          rows={3}
          maxLength={CONSEGNA_MSG_MAX}
          placeholder="Es.: la bassline è nel pattern A, non sono sicuro del break."
          value={messaggio}
          onChange={(e) => setMessaggio(e.target.value)}
        />
        {errore && (
          <p className="ds-message" data-tone="error" role="alert">
            {errore}
          </p>
        )}
        {fatto && (
          <p className="ds-message" data-tone="ok" role="status">
            {fatto}
          </p>
        )}
        <div className="ds-tour-actions">
          {row && (
            <button type="button" className="hw-btn hw-btn--small" disabled={lavoro} onClick={() => void fai("ritira")}>
              Ritira
            </button>
          )}
          <span className="ds-tour-grow" />
          <button type="button" className="hw-btn hw-btn--small ds-tour-next" disabled={lavoro || !nome.trim()} onClick={() => void fai("manda")}>
            {lavoro ? "Un attimo…" : row ? "Aggiorna" : "Manda"}
          </button>
        </div>
      </div>
    </div>
  );
}

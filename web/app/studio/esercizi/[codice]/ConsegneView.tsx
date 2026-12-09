"use client";

// La consegna scelta suona nel lettore dei link di ascolto (le registrazioni dello studente dalle copie pubbliche della
// consegna); sotto, il messaggio e l'elenco delle altre.
import Link from "next/link";
import { useState } from "react";
import { normalize } from "@/lib/daw/project";
import { createClient } from "@/lib/supabase/client";
import { Player } from "../../../ascolta/[codice]/Player";

export type ConsegnaInsegnante = {
  id: string;
  codice: string;
  nome: string;
  messaggio: string;
  data: unknown;
  created_at: string;
  updated_at: string;
  risposta?: string;
  risposta_at?: string | null;
};
export const RISPOSTA_MAX = 1500;

// La risposta alla consegna: lo studente la legge nella scheda dell'esercizio (consegna_rispondi, migrazione 0017)
function Risposta({ c, onSaved }: { c: ConsegnaInsegnante; onSaved: (testo: string) => void }) {
  const [testo, setTesto] = useState(c.risposta ?? "");
  const [stato, setStato] = useState<"" | "salvo" | "salvata" | "errore">("");
  const salva = async () => {
    setStato("salvo");
    const { data, error } = await createClient().rpc("consegna_rispondi", { p_codice: c.codice, p_risposta: testo });
    if (error || data === false) return setStato("errore");
    onSaved(testo.trim());
    setStato("salvata");
  };
  return (
    <section className="ds-module" aria-labelledby="ds-risposta">
      <h2 id="ds-risposta" className="ds-module-title">
        La tua risposta a {c.nome}
      </h2>
      <label className="hw-visually-hidden" htmlFor="ds-risposta-testo">
        La tua risposta
      </label>
      <textarea
        id="ds-risposta-testo"
        className="ds-report-text"
        rows={4}
        maxLength={RISPOSTA_MAX}
        placeholder="Es.: il groove funziona. La bassline copre il kick sul primo battito: prova a spostarla in levare."
        value={testo}
        onChange={(e) => {
          setTesto(e.target.value);
          setStato("");
        }}
      />
      <div className="ds-row">
        <button type="button" className="ds-pad ds-pad--primary" disabled={stato === "salvo" || testo.trim() === (c.risposta ?? "")} onClick={() => void salva()}>
          {stato === "salvo" ? "Un attimo…" : c.risposta ? "Aggiorna la risposta" : "Manda la risposta"}
        </button>
        {stato === "salvata" && (
          <span className="ds-message" data-tone="ok" role="status">
            {testo.trim() ? `Mandata: ${c.nome} la legge nel suo studio.` : "Risposta tolta."}
          </span>
        )}
        {stato === "errore" && (
          <span className="ds-message" data-tone="error" role="alert">
            Non sono riuscito a salvarla: riprova.
          </span>
        )}
      </div>
      <p className="ds-meta">Lascia vuoto e salva per toglierla. Se {c.nome} ritira la consegna, la risposta sparisce con lei.</p>
    </section>
  );
}

const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function ConsegneView({
  esercizio,
  esercizioCodice,
  consegne,
  scelta,
}: {
  esercizio: string;
  esercizioCodice: string;
  consegne: ConsegnaInsegnante[];
  scelta?: string;
}) {
  // le risposte salvate in questa visita (la lista arriva dal server una volta sola)
  const [risposte, setRisposte] = useState<Record<string, string>>({});
  const conRisposta = (x: ConsegnaInsegnante) => ({ ...x, risposta: risposte[x.codice] ?? x.risposta ?? "" });
  const c = conRisposta(consegne.find((x) => x.codice === scelta) ?? consegne[0]);
  return (
    <Player
      key={c.codice}
      codice={c.codice}
      title={c.nome}
      project={normalize(c.data)}
      updatedAt={c.updated_at}
      count={false}
      label={`Consegna · ${esercizio}`}
    >
      {c.messaggio && (
        <section className="ds-module" aria-labelledby="ds-consegna-msg">
          <h2 id="ds-consegna-msg" className="ds-module-title">
            Il messaggio di {c.nome}
          </h2>
          <p className="ds-lead ds-consegna-text">{c.messaggio}</p>
        </section>
      )}
      <Risposta key={c.codice} c={c} onSaved={(t) => setRisposte((r) => ({ ...r, [c.codice]: t }))} />
      <section className="ds-module" aria-labelledby="ds-consegne-tutte">
        <h2 id="ds-consegne-tutte" className="ds-module-title">
          {consegne.length === 1 ? "1 consegna" : `${consegne.length} consegne`}
        </h2>
        <ul className="ds-list">
          {consegne.map((x) => (
            <li key={x.codice}>
              <div>
                <strong>{x.nome}</strong>
                <div className="ds-meta">
                  mandata il {quando(x.updated_at)}
                  {x.messaggio ? " · con un messaggio" : ""}
                  {conRisposta(x).risposta ? " · hai risposto" : ""}
                </div>
              </div>
              {x.codice === c.codice ? (
                <span className="ds-meta" aria-current="true">
                  ▶ in ascolto
                </span>
              ) : (
                <Link href={`/studio/esercizi/${esercizioCodice}?c=${x.codice}`} className="ds-pad">
                  Ascolta
                </Link>
              )}
            </li>
          ))}
        </ul>
        <p className="ds-meta">
          Vedi solo quello che lo studente ha scelto di mandarti, com&apos;era in quel momento; se la ritira, sparisce anche da qui.
        </p>
        <Link href="/studio" className="ds-pad">
          Torna al tuo studio
        </Link>
      </section>
    </Player>
  );
}

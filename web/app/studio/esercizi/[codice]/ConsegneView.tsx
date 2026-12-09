"use client";

// La consegna scelta suona nel lettore dei link di ascolto (le registrazioni dello studente dalle copie pubbliche della
// consegna); sotto, il messaggio e l'elenco delle altre.
import Link from "next/link";
import { normalize } from "@/lib/daw/project";
import { Player } from "../../../ascolta/[codice]/Player";

export type ConsegnaInsegnante = { id: string; codice: string; nome: string; messaggio: string; data: unknown; created_at: string; updated_at: string };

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
  const c = consegne.find((x) => x.codice === scelta) ?? consegne[0];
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

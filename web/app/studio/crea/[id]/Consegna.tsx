"use client";

// La consegna di un esercizio (modalità lezione): nei progetti copiati da /esercizio/<codice> resta in basso a sinistra,
// aperta o ridotta a una pillola. "Chiedi al coach" apre la chat: il coach conosce la consegna e dà indizi.
// "Manda all'insegnante" (solo se la copia è ancora legata all'esercizio) apre MandaConsegna.
import { useEffect, useState } from "react";
import type { Esercizio, Project } from "@/lib/daw/project";
import { loadConsegna, MandaConsegna, type ConsegnaRow } from "./MandaConsegna";

export function Consegna({
  esercizio,
  onAsk,
  projectId,
  esercizioId,
  getProject,
}: {
  esercizio: Esercizio;
  onAsk: (text?: string) => void;
  projectId: string;
  esercizioId?: string | null;
  getProject: () => Project;
}) {
  const [small, setSmall] = useState(false);
  const [row, setRow] = useState<ConsegnaRow | null>(null);
  const [manda, setManda] = useState(false);
  useEffect(() => {
    if (esercizioId) void loadConsegna(projectId).then(setRow);
  }, [projectId, esercizioId]);
  return (
    <div className="ds-lesson ds-consegna" data-small={small} role="region" aria-label={`Esercizio: ${esercizio.titolo}`}>
      <div className="ds-tour-head">
        <button type="button" className="ds-lesson-title" onClick={() => setSmall(!small)} title={small ? "Apri la consegna" : "Riduci"}>
          Esercizio · {esercizio.titolo}
        </button>
        {!small && (
          <button type="button" className="ds-tour-x" aria-label="Riduci la consegna" onClick={() => setSmall(true)}>
            –
          </button>
        )}
      </div>
      {!small && (
        <>
          <p className="ds-tour-text ds-consegna-text">{esercizio.consegna || "L'insegnante non ha scritto una consegna: ascolta il progetto e chiedi al coach."}</p>
          {row?.risposta && (
            <div className="ds-consegna-risposta" role="note" aria-label="La risposta dell'insegnante">
              <p className="ds-label">
                L&apos;insegnante ha risposto
                {row.risposta_at ? ` il ${new Date(row.risposta_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}` : ""}
                {row.risposta_at && row.risposta_at < row.updated_at ? " (alla versione di prima)" : ""}
              </p>
              <p className="ds-tour-text ds-consegna-text">{row.risposta}</p>
            </div>
          )}
          <div className="ds-tour-actions">
            {esercizioId && (
              <button type="button" className="hw-btn hw-btn--small" onClick={() => setManda(true)} title={row ? "Mandata: aggiorna o ritira" : undefined}>
                {row ? "✓ Mandata" : "Manda all'insegnante"}
              </button>
            )}
            <span className="ds-tour-grow" />
            <button
              type="button"
              className="hw-btn hw-btn--small ds-tour-next"
              onClick={() => onAsk(row?.risposta ? `L'insegnante mi ha risposto: "${row.risposta}". Come lo sistemo?` : undefined)}
            >
              Chiedi al coach
            </button>
          </div>
        </>
      )}
      {manda && esercizioId && (
        <MandaConsegna
          projectId={projectId}
          esercizioId={esercizioId}
          titolo={esercizio.titolo}
          row={row}
          getProject={getProject}
          onDone={setRow}
          onClose={() => setManda(false)}
        />
      )}
    </div>
  );
}

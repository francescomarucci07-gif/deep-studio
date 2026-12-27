"use client";

// In fondo a Il tuo studio, "Il tuo account": Scarica i miei dati (uno zip con tutto, lib/esporta-dati.ts) e cancella
// l'account con tutto quello che c'è dentro (lib/account.ts). Si scrive CANCELLA per sbloccare il pulsante: non si torna indietro.
import { useState } from "react";
import { deleteAccount } from "@/lib/account";
import { exportData } from "@/lib/esporta-dati";
import { createClient } from "@/lib/supabase/client";

const PAROLA = "CANCELLA";

export function CancellaAccount({ userId }: { userId: string }) {
  const [aperto, setAperto] = useState(false);
  const [parola, setParola] = useState("");
  const [stato, setStato] = useState<"" | "lavoro" | "errore">("");
  const [testo, setTesto] = useState("");
  const [scarico, setScarico] = useState<"" | "lavoro" | "fatto" | "errore">("");
  const [testoScarico, setTestoScarico] = useState("");

  const scarica = async () => {
    setScarico("lavoro");
    try {
      const blob = await exportData(createClient(), userId, setTestoScarico);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `deep-studio-dati-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setScarico("fatto");
      setTestoScarico(`Fatto: ${(blob.size / 1e6).toFixed(1).replace(".", ",")} MB. Dentro c'è un LEGGIMI che spiega ogni file.`);
    } catch (e) {
      setScarico("errore");
      setTestoScarico(e instanceof Error ? e.message : String(e));
    }
  };

  const cancella = async () => {
    setStato("lavoro");
    try {
      await deleteAccount(createClient(), userId, setTesto);
      window.location.href = "/?account=cancellato";
    } catch (e) {
      setStato("errore");
      setTesto(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <section className="ds-module ds-libreria" aria-labelledby="ds-account">
      <h2 id="ds-account" className="ds-module-title">
        Il tuo account
      </h2>
      <div className="ds-row ds-row--between">
        <p className="ds-lead">Scarica in uno zip tutto quello che hai qui: progetti, cronologia, chat del coach, sample.</p>
        <button type="button" className="ds-pad ds-pad--small" disabled={scarico === "lavoro"} onClick={() => void scarica()}>
          Scarica i miei dati
        </button>
      </div>
      {testoScarico && (
        <p className="ds-message" data-tone={scarico === "errore" ? "error" : undefined} aria-live="polite">
          {testoScarico}
        </p>
      )}
      {!aperto ? (
        <div className="ds-row ds-row--between">
          <p className="ds-lead">Puoi cancellare l&apos;account e tutto quello che c&apos;è dentro quando vuoi.</p>
          <button type="button" className="ds-pad ds-pad--small" onClick={() => setAperto(true)}>
            Cancella il mio account…
          </button>
        </div>
      ) : (
        <>
          <p className="ds-lead">
            Spariscono per sempre: i progetti con la cronologia e la chat del coach, i tuoi sample e le registrazioni, i link
            di ascolto, gli esercizi (con le consegne che hai ricevuto), le consegne che hai mandato, i mix caricati con le
            analisi, le segnalazioni. Chi ha copiato un tuo esercizio tiene la sua copia, senza i tuoi sample. Se vuoi
            tenerti tutto, prima premi <strong>Scarica i miei dati</strong>.
          </p>
          <label className="ds-label" htmlFor="ds-account-parola">
            Per confermare scrivi {PAROLA}
          </label>
          <input
            id="ds-account-parola"
            className="ds-rename-input"
            autoComplete="off"
            value={parola}
            disabled={stato === "lavoro"}
            onChange={(e) => setParola(e.target.value)}
          />
          <div className="ds-row">
            <button
              type="button"
              className="ds-pad ds-pad--danger"
              disabled={parola.trim().toUpperCase() !== PAROLA || stato === "lavoro"}
              onClick={() => void cancella()}
            >
              Cancella tutto
            </button>
            <button
              type="button"
              className="ds-pad"
              disabled={stato === "lavoro"}
              onClick={() => {
                setAperto(false);
                setParola("");
                setStato("");
                setTesto("");
              }}
            >
              Annulla
            </button>
          </div>
          {testo && (
            <p className="ds-message" data-tone={stato === "errore" ? "error" : undefined} aria-live="polite">
              {testo}
            </p>
          )}
        </>
      )}
    </section>
  );
}

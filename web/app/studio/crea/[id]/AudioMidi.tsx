"use client";

// Audio → MIDI nel Roll: registri con il microfono (o carichi un file) una melodia cantata o suonata, Basic Pitch la
// trascrive nel browser (lib/daw/audio-midi.ts) e le note vanno nello strumento della scheda (Bass, Lead o Lead 2) del
// pattern che stai modificando. L'audio non esce dal computer e non si salva.
import { useEffect, useRef, useState } from "react";
import { MAX_SECONDS, toRollNotes, transcribe, type AudioInst, type HeardNote } from "@/lib/daw/audio-midi";
import { noteName } from "@/lib/daw/project";
import { recordInput, type InputRecording } from "@/lib/daw/audio-input";
import { Livello, SceltaIngresso, useIngresso } from "@/components/Ingresso";
import { useDialogo } from "@/components/useDialogo";

type Stato = { tipo: "pronto" } | { tipo: "registro"; da: number } | { tipo: "ascolto"; pct: number } | { tipo: "fatto" } | { tipo: "errore"; testo: string };

export function AudioMidi({
  inst,
  label,
  slot,
  bpm,
  steps,
  onApply,
  onClose,
}: {
  inst: AudioInst;
  label: string;
  slot: string;
  bpm: number;
  steps: number;
  onApply: (notes: ReturnType<typeof toRollNotes>) => void;
  onClose: () => void;
}) {
  const dlg = useDialogo();
  const [stato, setStato] = useState<Stato>({ tipo: "pronto" });
  const [heard, setHeard] = useState<HeardNote[]>([]);
  const [align, setAlign] = useState(true);
  const [tick, setTick] = useState(0);
  const rec = useRef<InputRecording | null>(null);
  const ingresso = useIngresso();
  const [scheda, setScheda] = useState(false); // la scelta dell'ingresso apre il microfono: solo se la chiedi
  const conScheda = scheda || ingresso.device !== "";
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seconds = Math.min(MAX_SECONDS, (steps / 4) * (60 / bpm) + 1); // la durata del pattern, più un secondo
  const notes = toRollNotes(heard, bpm, inst, steps, align);

  // onClose cambia a ogni ridisegno dello studio: lo tengo in un ref, così l'effetto gira una volta sola (altrimenti a
  // ogni ridisegno fermerebbe la registrazione)
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (stopTimer.current) clearTimeout(stopTimer.current);
      if (rec.current) {
        rec.current.recorder.onstop = null; // finestra chiusa: niente trascrizione
        if (rec.current.recorder.state === "recording") rec.current.recorder.stop();
        rec.current.close();
      }
    };
  }, []);
  // il contatore dei secondi mentre registri
  useEffect(() => {
    if (stato.tipo !== "registro") return;
    const id = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [stato.tipo]);

  const ascolta = async (blob: Blob) => {
    setStato({ tipo: "ascolto", pct: 0 });
    try {
      const h = await transcribe(blob, (p) => setStato({ tipo: "ascolto", pct: p }));
      setHeard(h);
      setStato(h.length ? { tipo: "fatto" } : { tipo: "errore", testo: "Non ho sentito note chiare. Prova più vicino al microfono, una nota alla volta." });
    } catch (e) {
      setStato({ tipo: "errore", testo: `Non sono riuscito ad ascoltarlo (${e instanceof Error ? e.message : "errore"}). Prova un altro file, per esempio WAV o MP3.` });
    }
  };

  const registra = async () => {
    try {
      // niente filtri del telefono (rovinano l'intonazione): li toglie recordInput
      const input = await recordInput(ingresso.device, ingresso.channel);
      const r = input.recorder;
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        input.close();
        rec.current = null;
        if (stopTimer.current) clearTimeout(stopTimer.current);
        void ascolta(new Blob(parts, { type: r.mimeType }));
      };
      rec.current = input;
      r.start();
      setTick(0);
      setStato({ tipo: "registro", da: Date.now() });
      stopTimer.current = setTimeout(() => r.state === "recording" && r.stop(), seconds * 1000);
    } catch {
      setStato({ tipo: "errore", testo: "Non posso usare il microfono: controlla il permesso del browser, oppure carica un file." });
    }
  };

  const elapsed = stato.tipo === "registro" ? Math.min(seconds, (Date.now() - stato.da) / 1000) : 0;
  void tick; // fa ridisegnare il contatore

  return (
    <div className="ds-report-back" onClick={onClose}>
      <div className="ds-report" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="ds-audiomidi-title" onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id="ds-audiomidi-title" className="ds-tour-title">
            Da audio a note · {label}
          </h2>
          <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={onClose}>
            ✕
          </button>
        </div>
        <p className="ds-tour-text">
          Canta o suona una melodia (una nota alla volta funziona meglio) e la trasformo in note del {label} nel pattern {slot}.
          Ascolto fino a {Math.round(seconds)} secondi, la lunghezza del pattern. L&apos;audio resta nel tuo browser.
        </p>

        {stato.tipo === "registro" ? (
          <>
            <Livello read={() => rec.current?.level() ?? null} />
            <div className="ds-tour-actions">
              <span className="ds-audiomidi-rec" aria-live="polite">
                ● Registro… {elapsed.toFixed(1)} / {Math.round(seconds)} s
              </span>
              <span className="ds-tour-grow" />
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={() => rec.current?.recorder.stop()}>
                ■ Basta così
              </button>
            </div>
          </>
        ) : stato.tipo === "ascolto" ? (
          <p className="ds-tour-text" aria-live="polite">
            Ascolto le note… {Math.round(stato.pct * 100)}%
          </p>
        ) : (
          <>
            {conScheda && <SceltaIngresso ingresso={ingresso} on nota="Canta come farai davvero: la barra deve stare verde, mai rossa." />}
            <div className="ds-tour-actions">
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={() => void registra()}>
                ● Registra
              </button>
              {!conScheda && (
                <button type="button" className="hw-btn hw-btn--small" onClick={() => setScheda(true)}>
                  🎚 Scheda audio
                </button>
              )}
              <label className="hw-btn hw-btn--small ds-audiomidi-file">
                Carica un file
                <input
                  type="file"
                  accept="audio/*"
                  className="hw-visually-hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void ascolta(f);
                  }}
                />
              </label>
            </div>
          </>
        )}

        {stato.tipo === "fatto" && (
          <>
            <p className="ds-tour-text">
              Ho sentito {notes.length} {notes.length === 1 ? "nota" : "note"}:{" "}
              <span className="ds-audiomidi-notes">{notes.slice(0, 24).map((x) => noteName(x.n)).join(" · ")}</span>
              {notes.length > 24 ? " …" : ""}
            </p>
            <label className="ds-audiomidi-check">
              <input type="checkbox" checked={align} onChange={(e) => setAlign(e.target.checked)} /> Fai partire la prima nota sul primo step
            </label>
            <div className="ds-tour-actions">
              <span className="ds-tour-grow" />
              <button
                type="button"
                className="hw-btn hw-btn--small ds-tour-next"
                disabled={!notes.length}
                onClick={() => {
                  onApply(notes);
                  onClose();
                }}
              >
                Metti nel pattern {slot}
              </button>
            </div>
            <p className="ds-meta">Prende il posto delle note del {label} in questo pattern. Se non ti piace: Annulla (Ctrl+Z).</p>
          </>
        )}
        {stato.tipo === "errore" && (
          <p className="ds-message" data-tone="error" role="alert">
            {stato.testo}
          </p>
        )}
      </div>
    </div>
  );
}

"use client";

// Il pannello di un canale Sample (ADR-0002): se è vuoto scegli un sample dalla tua libreria (I miei sample), se ce l'ha
// lo provi e regoli inizio, fine e tono, lo cambi o lo togli dal progetto.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SAMPLE_FITS, SAMPLE_PITCH, samplePlayback, type SampleCh, type SampleSlot } from "@/lib/daw/project";
import { createClient } from "@/lib/supabase/client";
import { FormaOnda } from "./FormaOnda";
import { useDialogo } from "@/components/useDialogo";

type Row = { id: string; nome: string; durata: number | string; path: string };
const sec = (v: number) => `${v.toFixed(2).replace(".", ",")} s`;

export function SampleCanale({
  ch,
  label,
  slot,
  bpm,
  onAssign,
  onChange,
  onRemove,
  onPreview,
  onClose,
}: {
  ch: SampleCh;
  label: string;
  slot: SampleSlot | undefined;
  bpm: number;
  onAssign: (row: Row) => void;
  onChange: (patch: Partial<Pick<SampleSlot, "start" | "end" | "pitch" | "fit" | "mode">>) => void;
  onRemove: () => void;
  onPreview: () => void;
  onClose: () => void;
}) {
  const dlg = useDialogo();
  const [scegli, setScegli] = useState(!slot);
  const [list, setList] = useState<Row[] | null>(null);
  const [errore, setErrore] = useState("");
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!scegli || list) return;
    void createClient()
      .from("samples")
      .select("id, nome, durata, path")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setErrore(error.message);
        setList((data ?? []) as Row[]);
      });
  }, [scegli, list]);

  const fine = slot ? (slot.end > 0 ? slot.end : slot.durata) : 0;

  return (
    <div className="ds-report-back" onClick={onClose}>
      <div className="ds-report" ref={dlg} role="dialog" aria-modal="true" aria-labelledby={`ds-smp-${ch}`} onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id={`ds-smp-${ch}`} className="ds-tour-title">
            {label}
            {slot ? ` · ${slot.nome}` : ""}
          </h2>
          <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={onClose}>
            ✕
          </button>
        </div>

        {scegli ? (
          <>
            <p className="ds-tour-text">Scegli uno dei tuoi sample: suonerà sugli step che accendi in questa riga, con il suo canale nel Mixer.</p>
            {list === null ? (
              <p className="ds-tour-text">Un attimo…</p>
            ) : list.length === 0 ? (
              <p className="ds-tour-text">
                Non hai ancora sample. Registrane uno in <Link href="/studio/sample">I miei sample</Link> e torna qui.
              </p>
            ) : (
              <ul className="ds-smp-list" aria-label="I tuoi sample">
                {list.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      className="hw-btn hw-btn--small"
                      aria-pressed={slot?.id === r.id}
                      onClick={() => {
                        onAssign(r);
                        setScegli(false);
                      }}
                    >
                      {r.nome}
                      <span className="ds-meta"> · {sec(Number(r.durata))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="ds-meta">
              <Link href="/studio/sample">I miei sample</Link>: registra o carica suoni nuovi.
            </p>
          </>
        ) : slot ? (
          <>
            <div className="ds-tour-actions">
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={onPreview}>
                ▶ Prova
              </button>
              <span className="ds-meta">
                Suona da {sec(slot.start)} a {sec(fine)}
                {slot.pitch ? `, tono ${slot.pitch > 0 ? "+" : ""}${slot.pitch}` : ""}
              </span>
            </div>
            <FormaOnda path={slot.path} durata={slot.durata} start={slot.start} end={slot.end} onChange={onChange} onDone={onPreview} />
            <label className="ds-label" htmlFor={`ds-smp-start-${ch}`}>
              Inizio
            </label>
            <input
              id={`ds-smp-start-${ch}`}
              type="range"
              className="ds-smp-range"
              min={0}
              max={slot.durata}
              step={0.01}
              value={slot.start}
              onChange={(e) => onChange({ start: Math.min(Number(e.target.value), fine - 0.02) })}
              onPointerUp={onPreview}
            />
            <label className="ds-label" htmlFor={`ds-smp-end-${ch}`}>
              Fine
            </label>
            <input
              id={`ds-smp-end-${ch}`}
              type="range"
              className="ds-smp-range"
              min={0}
              max={slot.durata}
              step={0.01}
              value={fine}
              onChange={(e) => {
                const v = Math.max(Number(e.target.value), slot.start + 0.02);
                onChange({ end: v >= slot.durata - 0.005 ? 0 : v });
              }}
              onPointerUp={onPreview}
            />
            <label className="ds-label" htmlFor={`ds-smp-pitch-${ch}`}>
              Tono (semitoni): {slot.pitch > 0 ? "+" : ""}
              {slot.pitch}
            </label>
            <input
              id={`ds-smp-pitch-${ch}`}
              type="range"
              className="ds-smp-range"
              min={-SAMPLE_PITCH}
              max={SAMPLE_PITCH}
              step={1}
              value={slot.pitch}
              onChange={(e) => onChange({ pitch: Number(e.target.value) })}
              onPointerUp={onPreview}
            />
            <p className="ds-meta">
              {slot.fit && slot.mode === "stretch"
                ? "In modalità Stretch il tono cambia solo l'intonazione: la durata resta quella dei battiti scelti."
                : "Come un campionatore: più alto è anche più veloce, più basso più lento."}
            </p>
            <span className="ds-label" id={`ds-smp-fit-${ch}`}>
              Adatta al tempo
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby={`ds-smp-fit-${ch}`}>
              {SAMPLE_FITS.map((f) => (
                <button
                  key={f}
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-pressed={(slot.fit ?? 0) === f}
                  onClick={() => {
                    onChange({ fit: f });
                    setTimeout(onPreview, 350); // lo stretch si prepara in un attimo
                  }}
                >
                  {f === 0 ? "No" : f === 0.5 ? "½ battito" : f === 1 ? "1 battito" : `${f} battiti`}
                </button>
              ))}
            </div>
            {!!slot.fit && (
              <div className="ds-smp-fit" role="group" aria-label="Come adattare">
                <button
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-pressed={slot.mode !== "stretch"}
                  title="Come un giradischi: più lento è anche più grave, più veloce più acuto"
                  onClick={() => {
                    onChange({ mode: "resample" });
                    setTimeout(onPreview, 50);
                  }}
                >
                  Resample
                </button>
                <button
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-pressed={slot.mode === "stretch"}
                  title="Cambia la durata ma non il tono: per le voci"
                  onClick={() => {
                    onChange({ mode: "stretch" });
                    setTimeout(onPreview, 350);
                  }}
                >
                  Stretch
                </button>
              </div>
            )}
            <p className="ds-meta">
              Dura {sec(samplePlayback(slot, bpm).seconds)}
              {slot.fit ? ` · ${slot.fit === 0.5 ? "mezzo battito" : slot.fit === 1 ? "1 battito" : `${slot.fit} battiti`} a ${bpm} BPM` : " (la sua durata)"}
            </p>
            <div className="ds-tour-actions">
              <button type="button" className="hw-btn hw-btn--small" onClick={() => setScegli(true)}>
                Cambia sample
              </button>
              <span className="ds-tour-grow" />
              <button
                type="button"
                className="hw-btn hw-btn--small"
                onClick={() => {
                  onRemove();
                  onClose();
                }}
              >
                Togli dal progetto
              </button>
            </div>
          </>
        ) : null}
        {errore && (
          <p className="ds-message" data-tone="error" role="alert">
            Non riesco a leggere i tuoi sample: {errore}
          </p>
        )}
      </div>
    </div>
  );
}

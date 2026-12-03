"use client";

// Il pannello di una clip audio della Song (come una clip audio nella Playlist di FL): se è nuova scegli la registrazione
// dalla tua libreria (I miei sample), poi la provi, tagli inizio e fine sulla forma d'onda, scegli battuta, traccia e
// volume, o la togli.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS, barSeconds, clipEndBar, clipSeconds, type Clip } from "@/lib/daw/project";
import { createClient } from "@/lib/supabase/client";
import { FormaOnda } from "./FormaOnda";

type Row = { id: string; nome: string; durata: number | string; path: string };
const sec = (v: number) => `${v.toFixed(1).replace(".", ",")} s`;

export function ClipAudio({
  clip,
  bpm,
  songBars,
  at,
  onAdd,
  onChange,
  onRemove,
  onPreview,
  onStop,
  onClose,
}: {
  clip: Clip | undefined; // undefined = clip nuova: scegli la registrazione
  bpm: number;
  songBars: number;
  at: number; // la battuta dove parte una clip nuova (il marker ▶)
  onAdd: (row: Row) => void;
  onChange: (patch: Partial<Pick<Clip, "bar" | "track" | "start" | "end" | "gain">>) => void;
  onRemove: () => void;
  onPreview: () => void;
  onStop: () => void;
  onClose: () => void;
}) {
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
    if (clip || list) return;
    void createClient()
      .from("samples")
      .select("id, nome, durata, path")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setErrore(error.message);
        setList((data ?? []) as Row[]);
      });
  }, [clip, list]);

  const close = () => {
    onStop();
    onClose();
  };
  const bars = clip ? clipEndBar(clip, bpm) - clip.bar : 0;

  return (
    <div className="ds-report-back" onClick={close}>
      <div className="ds-report" role="dialog" aria-modal="true" aria-labelledby="ds-clip-title" onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id="ds-clip-title" className="ds-tour-title">
            {clip ? `Clip audio · ${clip.nome}` : "Nuova clip audio"}
          </h2>
          <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={close}>
            ✕
          </button>
        </div>

        {!clip ? (
          <>
            <p className="ds-tour-text">
              Scegli una registrazione: parte all&apos;inizio della battuta {at + 1} (il marker ▶) e suona tutta, alla sua velocità, quando la
              canzone passa di lì. Poi puoi spostarla.
            </p>
            {list === null ? (
              <p className="ds-tour-text">Un attimo…</p>
            ) : list.length === 0 ? (
              <p className="ds-tour-text">
                Non hai ancora registrazioni. Registrane una in <Link href="/studio/sample">I miei sample</Link> e torna qui.
              </p>
            ) : (
              <ul className="ds-smp-list" aria-label="Le tue registrazioni">
                {list.map((r) => (
                  <li key={r.id}>
                    <button type="button" className="hw-btn hw-btn--small" onClick={() => onAdd(r)}>
                      {r.nome}
                      <span className="ds-meta"> · {sec(Number(r.durata))}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <>
            <div className="ds-tour-actions">
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={onPreview}>
                ▶ Prova
              </button>
              <button type="button" className="hw-btn hw-btn--small" onClick={onStop}>
                ■ Stop
              </button>
              <span className="ds-meta">
                Battute {clip.bar + 1}–{clip.bar + bars} · {sec(clipSeconds(clip))}
              </span>
            </div>
            <FormaOnda path={clip.path} durata={clip.durata} start={clip.start} end={clip.end} onChange={onChange} onDone={onPreview} />
            <p className="ds-meta">Trascina i bordi per tagliare l&apos;inizio e la fine.</p>

            <span className="ds-label" id="ds-clip-bar">
              Parte alla battuta
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby="ds-clip-bar">
              <button type="button" className="hw-btn hw-btn--small" aria-label="Una battuta prima" disabled={clip.bar <= 0} onClick={() => onChange({ bar: clip.bar - 1 })}>
                −
              </button>
              <span className="ds-clip-bar" aria-live="polite">
                {clip.bar + 1}
              </span>
              <button
                type="button"
                className="hw-btn hw-btn--small"
                aria-label="Una battuta dopo"
                disabled={clip.bar >= songBars - 1}
                onClick={() => onChange({ bar: clip.bar + 1 })}
              >
                +
              </button>
              <button type="button" className="hw-btn hw-btn--small" disabled={clip.bar === at} onClick={() => onChange({ bar: at })}>
                Al marker ▶ ({at + 1})
              </button>
            </div>

            <span className="ds-label" id="ds-clip-track">
              Traccia (il suo canale nel Mixer)
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby="ds-clip-track">
              {AUDIO_TRACKS.map((t, i) => (
                <button key={t} type="button" className="hw-btn hw-btn--small" aria-pressed={clip.track === t} onClick={() => onChange({ track: t })}>
                  Audio {i + 1}
                </button>
              ))}
            </div>

            <label className="ds-label" htmlFor="ds-clip-gain">
              Volume della clip: {Math.round(clip.gain * 100)}%
            </label>
            <input
              id="ds-clip-gain"
              type="range"
              className="ds-smp-range"
              min={0}
              max={1.5}
              step={0.05}
              value={clip.gain}
              onChange={(e) => onChange({ gain: Number(e.target.value) })}
            />
            <p className="ds-meta">
              Suona alla sua velocità (a {bpm} BPM una battuta dura {sec(barSeconds(bpm))}): registrala sopra il beat a questo tempo.
            </p>

            <div className="ds-tour-actions">
              <span className="ds-tour-grow" />
              <button
                type="button"
                className="hw-btn hw-btn--small"
                onClick={() => {
                  onRemove();
                  close();
                }}
              >
                Togli la clip
              </button>
            </div>
          </>
        )}
        {errore && (
          <p className="ds-message" data-tone="error" role="alert">
            Non riesco a leggere le tue registrazioni: {errore}
          </p>
        )}
      </div>
    </div>
  );
}

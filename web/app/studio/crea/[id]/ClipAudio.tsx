"use client";

// Il pannello di una clip audio della Song (come una clip audio nella Playlist di FL): se è nuova scegli la registrazione
// dalla tua libreria (I miei sample), poi la provi, tagli inizio e fine sulla forma d'onda, scegli battuta, traccia e
// volume, o la togli.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS, barSeconds, CLIP_MAX_SHIFT, clipEndBar, clipSeconds, type Clip, type ClipPatch } from "@/lib/daw/project";
import { createClient } from "@/lib/supabase/client";
import { FormaOnda } from "./FormaOnda";
import { useDialogo } from "@/components/useDialogo";

type Row = { id: string; nome: string; durata: number | string; path: string };
const sec = (v: number) => `${v.toFixed(1).replace(".", ",")} s`;
const ms = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(Math.round(v * 1000))} ms`;
const nudge = (v: number, d: number) => Math.max(-CLIP_MAX_SHIFT, Math.min(CLIP_MAX_SHIFT, Math.round(v * 1000 + d) / 1000));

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
  scala,
  onTune,
  onUntune,
}: {
  clip: Clip | undefined; // undefined = clip nuova: scegli la registrazione
  bpm: number;
  songBars: number;
  at: number; // la battuta dove parte una clip nuova (il marker ▶)
  onAdd: (row: Row) => void;
  onChange: (patch: ClipPatch) => void;
  onRemove: () => void;
  onPreview: () => void;
  onStop: () => void;
  onClose: () => void;
  scala: string | null; // la Scala del progetto ("La minore"), null = nessuna
  onTune: (strength: number, speedMs: number) => Promise<{ prima?: { cents: number } | null; errore?: string }>;
  onUntune: () => void;
}) {
  const dlg = useDialogo();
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
      <div className="ds-report" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="ds-clip-title" onClick={(e) => e.stopPropagation()}>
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

            <span className="ds-label" id="ds-clip-shift">
              A tempo: sposta di {ms(clip.shift ?? 0)}
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby="ds-clip-shift">
              {[-10, -1, 1, 10].map((d) => (
                <button
                  key={d}
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-label={`${d > 0 ? "Più tardi" : "Prima"} di ${Math.abs(d)} ms`}
                  onClick={() => onChange({ shift: nudge(clip.shift ?? 0, d) })}
                >
                  {d > 0 ? `+${d}` : `−${-d}`} ms
                </button>
              ))}
              <button type="button" className="hw-btn hw-btn--small" disabled={!clip.shift} onClick={() => onChange({ shift: 0 })}>
                0
              </button>
            </div>
            <p className="ds-meta">
              Se la voce arriva in ritardo rispetto al beat, spostala prima (−); se arriva in anticipo, più tardi (+). Ascolta in Song.
            </p>

            <div className="ds-clip-fades">
              <label className="ds-label" htmlFor="ds-clip-fadein">
                Fade in: {sec(clip.fadeIn ?? 0)}
              </label>
              <input
                id="ds-clip-fadein"
                type="range"
                className="ds-smp-range"
                min={0}
                max={Math.min(4, clipSeconds(clip))}
                step={0.05}
                value={clip.fadeIn ?? 0}
                onChange={(e) => onChange({ fadeIn: Number(e.target.value) })}
              />
              <label className="ds-label" htmlFor="ds-clip-fadeout">
                Fade out: {sec(clip.fadeOut ?? 0)}
              </label>
              <input
                id="ds-clip-fadeout"
                type="range"
                className="ds-smp-range"
                min={0}
                max={Math.min(4, clipSeconds(clip))}
                step={0.05}
                value={clip.fadeOut ?? 0}
                onChange={(e) => onChange({ fadeOut: Number(e.target.value) })}
              />
            </div>

            <Intonazione clip={clip} scala={scala} onTune={onTune} onUntune={onUntune} />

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

const SPEEDS = [
  { ms: 80, label: "Naturale", hint: "corregge piano: restano scivolate e vibrato" },
  { ms: 25, label: "Media", hint: "più precisa, si sente appena" },
  { ms: 0, label: "Robot", hint: "salta subito sulla nota: l'effetto autotune delle hit" },
];

// La correzione dell'intonazione: porta la voce sulle note della scala del progetto (un autotune semplice, non in tempo reale:
// calcola una copia intonata e la clip passa a quella; l'originale resta e ci si torna con un clic).
function Intonazione({
  clip,
  scala,
  onTune,
  onUntune,
}: {
  clip: Clip;
  scala: string | null;
  onTune: (strength: number, speedMs: number) => Promise<{ prima?: { cents: number } | null; errore?: string }>;
  onUntune: () => void;
}) {
  const [forza, setForza] = useState(clip.tune ?? 80);
  const [speed, setSpeed] = useState(80);
  const [stato, setStato] = useState<{ fase: "pronto" | "intono" | "fatto" | "errore"; testo?: string }>({ fase: "pronto" });
  const intona = async () => {
    setStato({ fase: "intono" });
    try {
      const r = await onTune(forza / 100, speed);
      if (r.errore) return setStato({ fase: "errore", testo: r.errore });
      setStato({
        fase: "fatto",
        testo: r.prima
          ? `Fatto. Prima eri in media a ${r.prima.cents} cent dalla nota giusta (sotto 15 non si sente). Premi ▶ Prova.`
          : "Fatto, ma non ho trovato note cantate: funziona su una voce sola, non su accordi o rumori.",
      });
    } catch (e) {
      setStato({ fase: "errore", testo: e instanceof Error ? e.message : "errore" });
    }
  };
  return (
    <div className="ds-clip-tune" role="group" aria-labelledby="ds-clip-tune">
      <span className="ds-label" id="ds-clip-tune">
        Intonazione {clip.orig ? `· intonata (forza ${clip.tune ?? 0}%)` : ""}
      </span>
      <p className="ds-meta">
        {scala
          ? `Porta la voce sulle note della scala del progetto: ${scala}.`
          : "Il progetto non ha una Scala: porto la voce sul semitono più vicino. Per le note giuste scegli la Scala nel Roll (o premi Trova)."}{" "}
        Funziona su una voce sola.
      </p>
      <label className="ds-label" htmlFor="ds-clip-forza">
        Forza: {forza}%
      </label>
      <input
        id="ds-clip-forza"
        type="range"
        className="ds-smp-range"
        min={0}
        max={100}
        step={5}
        value={forza}
        onChange={(e) => setForza(Number(e.target.value))}
      />
      <div className="ds-smp-fit" role="group" aria-label="Velocità della correzione">
        {SPEEDS.map((v) => (
          <button key={v.ms} type="button" className="hw-btn hw-btn--small" aria-pressed={speed === v.ms} title={v.hint} onClick={() => setSpeed(v.ms)}>
            {v.label}
          </button>
        ))}
      </div>
      <div className="ds-tour-actions">
        <button type="button" className="hw-btn hw-btn--small ds-tour-next" disabled={stato.fase === "intono"} onClick={() => void intona()}>
          {stato.fase === "intono" ? "Intono…" : clip.orig ? "🎯 Intona di nuovo" : "🎯 Intona"}
        </button>
        {clip.orig && (
          <button
            type="button"
            className="hw-btn hw-btn--small"
            disabled={stato.fase === "intono"}
            onClick={() => {
              onUntune();
              setStato({ fase: "pronto" });
            }}
          >
            ↩ Originale
          </button>
        )}
      </div>
      {stato.testo && (
        <p className={stato.fase === "errore" ? "ds-message" : "ds-meta"} data-tone={stato.fase === "errore" ? "error" : undefined} role="status">
          {stato.testo}
        </p>
      )}
      {clip.orig && stato.fase !== "fatto" && (
        <p className="ds-meta">La versione intonata va in I miei sample, una sola per clip: se rifai Intona la sostituisce. L&apos;originale resta lì.</p>
      )}
    </div>
  );
}

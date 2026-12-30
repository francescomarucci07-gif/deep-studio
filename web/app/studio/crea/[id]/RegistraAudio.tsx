"use client";

// Registrare nella Song: scegli la traccia, premi Registra, dopo il count-in la canzone parte dal marker ▶ e tu canti o
// suoni sopra (in cuffia). Allo Stop la registrazione diventa un MP3 in I miei sample e una clip su quella traccia.
import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS, type AudioTrack } from "@/lib/daw/project";
import { Livello, SceltaIngresso, useIngresso } from "@/components/Ingresso";
import { SAMPLE_MAX_SECONDS } from "@/lib/daw/samples";
import type { Studio } from "./useStudio";
import { useDialogo } from "@/components/useDialogo";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function RegistraAudio({ studio, onDone }: { studio: Studio; onDone: (clip: string) => void }) {
  const dlg = useDialogo(!!studio.audioRec);
  const { audioRec, startAudioRec, finishAudioRec, closeAudioRec, countInOn, counting: count } = studio;
  const [track, setTrack] = useState<AudioTrack>(audioRec?.track ?? "aud1");
  const [diritti, setDiritti] = useState(false);
  const ingresso = useIngresso();
  const pronto = audioRec?.stato === "pronto" || audioRec?.stato === "errore";
  const [avvio, setAvvio] = useState(false); // premuto Registra: chiudo la barra prima di aprire la registrazione
  const [, tick] = useState(0);
  const closeRef = useRef(closeAudioRec);
  closeRef.current = closeAudioRec;

  // finita e salvata: apro il pannello della clip nuova
  useEffect(() => {
    if (audioRec?.stato === "pronto" && audioRec.clip) onDone(audioRec.clip);
  }, [audioRec?.stato, audioRec?.clip, onDone]);
  useEffect(() => {
    if (audioRec?.stato !== "registro") return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [audioRec?.stato]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  if (!audioRec) return null;

  const busy = audioRec.stato === "registro" || audioRec.stato === "salvo";
  const secs = audioRec.da ? (Date.now() - audioRec.da) / 1000 : 0;

  return (
    <div className="ds-report-back" onClick={() => !busy && closeAudioRec()}>
      <div className="ds-report" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="ds-regaudio-title" onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id="ds-regaudio-title" className="ds-tour-title">
            Registra nella Song
          </h2>
          {!busy && (
            <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={closeAudioRec}>
              ✕
            </button>
          )}
        </div>

        {audioRec.stato === "registro" ? (
          <>
            <p className="ds-tour-text" aria-live="polite">
              <span className="ds-audiomidi-rec">
                ● {count > 0 ? `Pronti… ${count}` : `Registro ${clock(secs)}`}
              </span>{" "}
              dalla battuta {audioRec.bar + 1}, su Audio {AUDIO_TRACKS.indexOf(audioRec.track) + 1}
            </p>
            <Livello read={studio.micLevel} />
            <div className="ds-tour-actions">
              <span className="ds-tour-grow" />
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={() => void finishAudioRec()}>
                ■ Ferma e salva
              </button>
            </div>
            <p className="ds-meta">Puoi anche premere Stop o la barra spaziatrice. Al massimo {SAMPLE_MAX_SECONDS / 60} minuti.</p>
          </>
        ) : audioRec.stato === "salvo" ? (
          <p className="ds-tour-text" aria-live="polite">
            Salvo la registrazione in MP3 e la metto nella Song…
          </p>
        ) : (
          <>
            <p className="ds-tour-text">
              La canzone parte dal marker ▶ (battuta {audioRec.bar + 1}){countInOn ? " dopo 4 click" : ""}: canta o suona sopra. Allo Stop la
              registrazione diventa una clip che parte esattamente da quella battuta.
            </p>
            <p className="ds-meta">
              Usa le <strong>cuffie</strong>: con le casse il microfono registra anche il beat. Il ritardo di cuffie e microfono lo tolgo io.
            </p>
            <SceltaIngresso
              ingresso={ingresso}
              on={pronto && !avvio}
              nota="Per sentirti in cuffia senza ritardo usa il direct monitoring della scheda. Canta la parte più forte: la barra deve stare verde, mai rossa."
            />
            <span className="ds-label" id="ds-regaudio-track">
              Traccia
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby="ds-regaudio-track">
              {AUDIO_TRACKS.map((t, i) => (
                <button key={t} type="button" className="hw-btn hw-btn--small" aria-pressed={track === t} onClick={() => setTrack(t)}>
                  Audio {i + 1}
                </button>
              ))}
            </div>
            <label className="ds-audiomidi-check">
              <input type="checkbox" checked={diritti} onChange={(e) => setDiritti(e.target.checked)} /> Suono o canto io (o ho il permesso di
              registrarlo)
            </label>
            {audioRec.stato === "errore" && (
              <p className="ds-message" data-tone="error" role="alert">
                {audioRec.errore}
              </p>
            )}
            <div className="ds-tour-actions">
              <span className="ds-tour-grow" />
              <button type="button" className="hw-btn hw-btn--small ds-tour-next" disabled={!diritti || avvio} onClick={() => {
                  setAvvio(true);
                  setTimeout(() => void startAudioRec(track).finally(() => setAvvio(false)), 60);
                }}>
                ● Registra
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

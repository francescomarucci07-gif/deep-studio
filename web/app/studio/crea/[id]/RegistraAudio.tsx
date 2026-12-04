"use client";

// Registrare nella Song: scegli la traccia, premi Registra, dopo il count-in la canzone parte dal marker ▶ e tu canti o
// suoni sopra (in cuffia). Allo Stop la registrazione diventa un MP3 in I miei sample e una clip su quella traccia.
import { useEffect, useRef, useState } from "react";
import { AUDIO_TRACKS, type AudioTrack } from "@/lib/daw/project";
import {
  CHANNEL_KEY,
  INPUT_KEY,
  levelWord,
  listInputs,
  meterFill,
  openInput,
  peakDb,
  pickChannel,
  streamChannels,
  type InputChannel,
  type InputDevice,
} from "@/lib/daw/audio-input";
import { SAMPLE_MAX_SECONDS } from "@/lib/daw/samples";
import { store, stored } from "./ui";
import type { Studio } from "./useStudio";

const WORDS = { basso: "basso: alza il gain", buono: "buono", forte: "forte, va bene", troppo: "troppo forte: abbassa il gain" } as const;

// Il livello dell'ingresso mentre il pannello è aperto e non registri: un collegamento a parte al microfono, solo per la
// barra (non registra niente). Dà anche l'elenco degli ingressi, che ha i nomi solo dopo il permesso.
function useInputMeter(on: boolean, device: string, channel: InputChannel) {
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [channels, setChannels] = useState(2);
  const [error, setError] = useState("");
  const read = useRef<(() => number) | null>(null);
  useEffect(() => {
    if (!on) return;
    let stop = false;
    let ctx: AudioContext | null = null;
    let stream: MediaStream | null = null;
    const refresh = () => void listInputs().then((d) => !stop && setDevices(d));
    void (async () => {
      try {
        stream = await openInput(device || undefined);
      } catch {
        if (!stop) setError("Non posso usare il microfono: controlla il permesso del browser.");
        return;
      }
      if (stop) return stream.getTracks().forEach((t) => t.stop());
      setError("");
      refresh();
      const n = streamChannels(stream);
      setChannels(n);
      ctx = new AudioContext();
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      pickChannel(ctx, ctx.createMediaStreamSource(stream), channel, n).connect(an);
      const buf = new Float32Array(an.fftSize);
      read.current = () => {
        an.getFloatTimeDomainData(buf);
        return peakDb(buf);
      };
    })();
    navigator.mediaDevices?.addEventListener?.("devicechange", refresh);
    return () => {
      stop = true;
      read.current = null;
      navigator.mediaDevices?.removeEventListener?.("devicechange", refresh);
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
    };
  }, [on, device, channel]);
  return { devices, channels, error, read };
}

// la barra del livello: il picco tenuto per un attimo, rossa se satura
function Livello({ read }: { read: () => number | null }) {
  const [db, setDb] = useState(-60);
  const hold = useRef({ db: -60, t: 0 });
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      const v = readRef.current() ?? -60;
      const now = performance.now();
      const h = hold.current;
      // il picco resta un secondo (sopra −1 dB, due): così vedi il punto più forte della frase
      if (v >= h.db || now - h.t > (h.db >= -1 ? 2000 : 1000)) hold.current = { db: v, t: now };
      setDb(hold.current.db);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const w = levelWord(db);
  return (
    <div className="ds-rec-meter" data-level={w}>
      <div className="ds-rec-meter-bar" role="meter" aria-label="Livello dell'ingresso" aria-valuemin={-60} aria-valuemax={0} aria-valuenow={Math.round(db)}>
        <span style={{ width: `${meterFill(db) * 100}%` }} />
      </div>
      <span className="ds-meta">Livello: {WORDS[w]}</span>
    </div>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function RegistraAudio({ studio, onDone }: { studio: Studio; onDone: (clip: string) => void }) {
  const { audioRec, startAudioRec, finishAudioRec, closeAudioRec, countInOn, counting: count } = studio;
  const [track, setTrack] = useState<AudioTrack>(audioRec?.track ?? "aud1");
  const [diritti, setDiritti] = useState(false);
  const [device, setDevice] = useState(() => stored(INPUT_KEY) ?? "");
  const [channel, setChannel] = useState<InputChannel>(() => (stored(CHANNEL_KEY) as InputChannel | null) ?? "1");
  const pronto = audioRec?.stato === "pronto" || audioRec?.stato === "errore";
  const [avvio, setAvvio] = useState(false); // premuto Registra: chiudo la barra prima di aprire la registrazione
  const meter = useInputMeter(!!audioRec && pronto && !avvio, device, channel);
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
      <div className="ds-report" role="dialog" aria-modal="true" aria-labelledby="ds-regaudio-title" onClick={(e) => e.stopPropagation()}>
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
            <label className="ds-label" htmlFor="ds-regaudio-in">
              Ingresso
            </label>
            <select
              id="ds-regaudio-in"
              className="hw-select ds-rec-in"
              value={meter.devices.some((d) => d.id === device) ? device : ""}
              onChange={(e) => {
                setDevice(e.target.value);
                store(INPUT_KEY, e.target.value);
              }}
            >
              <option value="">Quello del computer (predefinito)</option>
              {meter.devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <span className="ds-label" id="ds-regaudio-ch">
              Canale
            </span>
            <div className="ds-smp-fit" role="group" aria-labelledby="ds-regaudio-ch">
              {(
                [
                  ["1", "Ingresso 1"],
                  ["2", "Ingresso 2"],
                  ["mix", "1 + 2"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-pressed={channel === v}
                  disabled={meter.channels < 2 && v !== "1"}
                  onClick={() => {
                    setChannel(v);
                    store(CHANNEL_KEY, v);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            {meter.error ? (
              <p className="ds-message" data-tone="error" role="alert">
                {meter.error}
              </p>
            ) : (
              <Livello read={() => meter.read.current?.() ?? null} />
            )}
            <p className="ds-meta">
              {meter.channels < 2
                ? "Questo ingresso ha un canale solo."
                : "Con una scheda audio scegli l'ingresso dove hai collegato il microfono (di solito l'1). Per sentirti in cuffia senza ritardo usa il direct monitoring della scheda."}{" "}
              Canta la parte più forte: la barra deve stare verde, mai rossa.
            </p>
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

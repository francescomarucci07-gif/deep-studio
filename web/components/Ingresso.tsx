"use client";

// La scheda audio, uguale in tutti i posti dove lo studio registra (● Registra audio nella Song, I miei sample,
// 🎤 Audio nel Roll): menu Ingresso, Canale 1 / 2 / 1 + 2 e la barra del livello. Le scelte si ricordano nel browser.
import { useEffect, useId, useRef, useState } from "react";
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

const WORDS = { basso: "basso: alza il gain", buono: "buono", forte: "forte, va bene", troppo: "troppo forte: abbassa il gain" } as const;

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage non disponibile: la scelta vale solo per questa visita
  }
}

// l'ingresso e il canale scelti (gli stessi in tutto lo studio)
export function useIngresso() {
  const [device, setDevice] = useState("");
  const [channel, setChannel] = useState<InputChannel>("1");
  const [ready, setReady] = useState(false);
  // letti dopo il primo disegno: la pagina di I miei sample si disegna anche sul server, dove localStorage non c'è
  useEffect(() => {
    setDevice(stored(INPUT_KEY) ?? "");
    setChannel((stored(CHANNEL_KEY) as InputChannel | null) ?? "1");
    setReady(true); // prima la barra non apre il microfono: lo aprirebbe due volte
  }, []);
  return {
    ready,
    device,
    channel,
    setDevice: (v: string) => {
      setDevice(v);
      store(INPUT_KEY, v);
    },
    setChannel: (v: InputChannel) => {
      setChannel(v);
      store(CHANNEL_KEY, v);
    },
  };
}
export type Ingresso = ReturnType<typeof useIngresso>;

// Il livello dell'ingresso mentre non registri: un collegamento a parte al microfono, solo per la barra (non registra
// niente). Dà anche l'elenco degli ingressi, che ha i nomi solo dopo il permesso.
export function useInputMeter(on: boolean, device: string, channel: InputChannel) {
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
export function Livello({ read }: { read: () => number | null }) {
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

// Menu Ingresso, Canale e barra del livello (accesa solo con on: mentre registri il microfono serve alla registrazione)
export function SceltaIngresso({ ingresso, on, nota }: { ingresso: Ingresso; on: boolean; nota?: string }) {
  const { device, channel, setDevice, setChannel } = ingresso;
  const meter = useInputMeter(on && ingresso.ready, device, channel);
  const id = useId();
  return (
    <>
      <label className="ds-label" htmlFor={`${id}-in`}>
        Ingresso
      </label>
      <select
        id={`${id}-in`}
        className="hw-select ds-rec-in"
        value={meter.devices.some((d) => d.id === device) ? device : ""}
        onChange={(e) => setDevice(e.target.value)}
      >
        <option value="">Quello del computer (predefinito)</option>
        {meter.devices.map((d) => (
          <option key={d.id} value={d.id}>
            {d.label}
          </option>
        ))}
      </select>
      <span className="ds-label" id={`${id}-ch`}>
        Canale
      </span>
      <div className="ds-smp-fit" role="group" aria-labelledby={`${id}-ch`}>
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
            onClick={() => setChannel(v)}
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
          : "Con una scheda audio scegli l'ingresso dove hai collegato il microfono (di solito l'1)."}{" "}
        {nota ?? "Prova la parte più forte: la barra deve stare verde, mai rossa."}
      </p>
    </>
  );
}

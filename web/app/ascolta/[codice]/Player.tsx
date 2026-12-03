"use client";

// Il lettore del link di ascolto: fa suonare la fotografia del progetto con lo stesso motore dello studio (Engine), in
// modalità Song dall'inizio alla fine. Se la canzone è vuota suona in loop il primo pattern pieno.
// Il cursore sotto l'onda sposta la posizione a sedicesimi (circa un ottavo di secondo): mentre suona riparte da lì, da
// fermo Ascolta parte da lì.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Onda } from "@/components/Onda";
import { Engine } from "@/lib/daw/engine";
import { SLOTS, STEPS, isEmptyPattern, songLength, songSeconds, type Project, type Slot } from "@/lib/daw/project";
import { loadProjectSamples } from "@/lib/daw/sample-cache";
import { createClient } from "@/lib/supabase/client";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

// Nella pagina di un esercizio: count = false (non conta gli ascolti), label sopra il titolo, children al posto dell'invito
export function Player({
  codice,
  title,
  project,
  updatedAt,
  count = true,
  label = "Ascolta · fatta con Deep Studio",
  children,
}: {
  codice: string;
  title: string;
  project: Project;
  updatedAt: string;
  count?: boolean;
  label?: string;
  children?: React.ReactNode;
}) {
  const hasSong = project.song.some(Boolean);
  const loopSlot: Slot = useMemo(() => SLOTS.find((s) => !isEmptyPattern(project.patterns[s])) ?? "A", [project]);
  const bars = hasSong ? songLength(project) : 0;
  const [playing, setPlaying] = useState(false);
  const steps = bars * STEPS; // la canzone in sedicesimi: la scala del cursore
  const [cur, setCur] = useState(-1); // il sedicesimo che suona (-1 = fermo)
  const engine = useRef<Engine | null>(null);
  const counted = useRef(false);
  const lastBar = useRef(-1);
  const lastStep = useRef(-1);
  const [from, setFrom] = useState(0); // il sedicesimo da cui parte Ascolta (il cursore, da fermo)
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumping = useRef(false); // mentre il cursore fa ripartire la musica: il motore torna indietro, ma non è la fine

  // i sample propri del link (le copie pubbliche): li scarico subito, non quando premi Ascolta (su iPhone l'audio deve
  // partire nell'istante del tocco, senza aspettare la rete)
  useEffect(() => {
    if (project.samples || project.clips?.length) void loadProjectSamples(project);
  }, [project]);

  useEffect(
    () => () => {
      engine.current?.close();
      if (seekTimer.current) clearTimeout(seekTimer.current);
    },
    [],
  );

  const stop = () => {
    engine.current?.stop();
    setPlaying(false);
    setCur(-1);
    setFrom(0);
    lastBar.current = -1;
    lastStep.current = -1;
  };
  const play = async (at = from) => {
    if (!engine.current) {
      engine.current = new Engine(
        () => project,
        () => ({ song: hasSong, editing: loopSlot }),
        (s, b) => {
          if (jumping.current) return;
          // la canzone è finita quando il motore torna indietro (alla battuta da cui era partito): o a una battuta prima,
          // o alla stessa battuta ma dall'inizio (se era partito dall'ultima)
          if (hasSong && b >= 0 && (b < lastBar.current || (b === lastBar.current && s < lastStep.current))) {
            stop();
            return;
          }
          if (b >= 0) {
            lastBar.current = b;
            lastStep.current = s;
          }
          setCur(b >= 0 ? b * STEPS + (s % STEPS) : -1);
        },
      );
    }
    lastBar.current = -1;
    lastStep.current = -1;
    await engine.current.start(hasSong ? Math.floor(at / STEPS) : 0, 0, hasSong ? at % STEPS : 0);
    setPlaying(true);
    // il contatore degli ascolti: una volta per visita
    if (count && !counted.current) {
      counted.current = true;
      // (la richiesta parte solo con then/await: senza, supabase-js la prepara e basta)
      void createClient()
        .rpc("ascolto_play", { p_codice: codice })
        .then(() => undefined);
    }
  };

  // il cursore: da fermo sceglie da dove partire; mentre suona salta lì (dopo un attimo, così trascinando non riparte a
  // ogni punto che attraversa)
  const seek = (to: number) => {
    setFrom(to);
    if (!playing) return;
    setCur(to);
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(async () => {
      jumping.current = true;
      engine.current?.stop();
      await play(to);
      jumping.current = false;
    }, 180);
  };

  const total = hasSong ? songSeconds(project) : 0;
  const pos = playing && cur >= 0 ? cur : from; // il sedicesimo mostrato
  const done = hasSong && steps ? (pos / steps) * total : 0;
  return (
    <div className="ds-stack ds-listen ds-glow">
      <section className="ds-module ds-listen-card">
        <p className="ds-meta">{label}</p>
        <h1 className="ds-heading">{title}</h1>
        <p className="ds-lead">
          {project.bpm} BPM · {hasSong ? `${bars} battute · ${clock(total)}` : `pattern ${loopSlot} in loop`} · aggiornata il{" "}
          {new Date(updatedAt).toLocaleDateString("it-IT", { day: "numeric", month: "long" })}
        </p>
        <div className="ds-row">
          <button type="button" className="ds-pad ds-pad--primary ds-listen-play" onClick={() => (playing ? stop() : void play(from))}>
            {playing ? "■ Stop" : "▶ Ascolta"}
          </button>
          {hasSong && (
            <span className="ds-listen-time" aria-live="off">
              {clock(Math.floor(done))} / {clock(total)}
            </span>
          )}
        </div>
        <Onda playing={playing} label={playing ? "La traccia sta suonando" : "La traccia è ferma"} />
        {hasSong && (
          <input
            type="range"
            className="ds-listen-seek"
            aria-label="Posizione nella canzone"
            aria-valuetext={`${clock(Math.floor(done))} di ${clock(total)}, battuta ${Math.floor(pos / STEPS) + 1}`}
            min={0}
            max={steps - 1}
            step={1}
            value={pos}
            style={{ "--fill": `${steps > 1 ? (pos / (steps - 1)) * 100 : 0}%` } as React.CSSProperties}
            onChange={(e) => seek(Number(e.target.value))}
          />
        )}
        <p className="ds-meta">I suoni nascono nel tuo browser mentre ascolti: alza il volume e usa le cuffie per il basso.</p>
      </section>
      {children ?? (
        <section className="ds-module">
          <h2 className="ds-module-title">Vuoi farne una tua?</h2>
          <p className="ds-lead">Deep Studio è uno studio house nel browser, con un coach che ti insegna mentre produci.</p>
          <Link href="/accedi" className="ds-pad">
            Prova Deep Studio
          </Link>
        </section>
      )}
    </div>
  );
}

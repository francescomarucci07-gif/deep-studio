"use client";

// Sul telefono lo studio è una colonna lunga (pad, Beat, Roll, Song, Mixer, Auto, coach). Questa barra resta in cima e porta
// a ogni vista con un tocco, come le schede del computer; si accende la vista che hai sotto gli occhi. Il primo pulsante è
// Play/Stop (come quelli del trasporto: suona il pattern o la canzone secondo Pat/Song), per non tornare su a ogni ascolto.
import { scorrimento } from "@/lib/movimento";
import { useEffect, useState } from "react";
import { VIEWS } from "./ui";

const SALTI = [...VIEWS.map((v) => ({ id: v.id as string, label: v.label, sel: `[data-panel="${v.id}"]` })), { id: "coach", label: "Coach", sel: ".console-coach" }];

export function Salti({ playing, songMode, onPlay, onStop }: { playing: boolean; songMode: boolean; onPlay: () => void; onStop: () => void }) {
  const [here, setHere] = useState("");
  useEffect(() => {
    // la vista accesa è quella che passa per la riga a un terzo dello schermo
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setHere((e.target as HTMLElement).dataset.salto ?? "");
      },
      { rootMargin: "-33% 0px -66% 0px" },
    );
    for (const s of SALTI) {
      const el = document.querySelector<HTMLElement>(s.sel);
      if (!el) continue;
      el.dataset.salto = s.id;
      io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  return (
    <nav className="hw-salti" aria-label="Vai a una vista">
      <button
        type="button"
        className="hw-salti-play"
        aria-pressed={playing}
        aria-label={playing ? "Stop" : songMode ? "Play della canzone" : "Play del pattern"}
        onClick={playing ? onStop : onPlay}
      >
        {playing ? "■" : "▶"}
      </button>
      {SALTI.map((s) => (
        <button
          key={s.id}
          type="button"
          aria-current={here === s.id ? "true" : undefined}
          onClick={() => document.querySelector(s.sel)?.scrollIntoView({ block: "start", behavior: scorrimento() })}
        >
          {s.label}
        </button>
      ))}
    </nav>
  );
}

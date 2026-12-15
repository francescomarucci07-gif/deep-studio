"use client";

// Il sidechain nella barra in alto: l'interruttore di sempre e, accanto, ▾ che apre le regolazioni.
// Quanto: di quanto scendono i canali a ogni kick. Durata: in quanti sedicesimi risalgono. Canali: chi "pompa".
import { useEffect, useRef, useState } from "react";
import { Knob } from "@/components/hw/Knob";
import { SC_DEFAULT, SC_RELEASE, SC_TARGETS, scOf, type Sidechain as Sc } from "@/lib/daw/project";
import { channelName, channelUsed } from "./ui";
import type { Studio } from "./useStudio";

export function Sidechain({ studio }: { studio: Studio }) {
  const { project, update } = studio;
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const sc = scOf(project);

  // si chiude con un clic fuori o con Esc
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const set = (patch: Partial<Sc>) =>
    update((p) => {
      p.sc = { ...scOf(p), ...patch };
    });

  return (
    <div className="hw-sc" ref={box}>
      <button
        type="button"
        className="hw-switch"
        aria-pressed={project.sidechain}
        onClick={() =>
          update((p) => {
            p.sidechain = !p.sidechain;
          })
        }
      >
        <span className="hw-switch-led" />
        <span className="hw-switch-cap" />
        <span className="hw-label">Sidechain</span>
      </button>
      <button
        type="button"
        className="hw-sc-open"
        aria-expanded={open}
        aria-label="Regola il sidechain"
        title="Regola il sidechain: quanto abbassa, quanto dura, su quali canali"
        onClick={() => setOpen((o) => !o)}
      >
        ▾
      </button>
      {open && (
        <div className="hw-sc-panel" role="dialog" aria-label="Sidechain">
          <p className="hw-sc-note">
            A ogni kick questi canali si abbassano e poi risalgono: è il &ldquo;pompaggio&rdquo; della house.
            {!project.sidechain && " Ora è spento: accendilo con l'interruttore."}
          </p>
          <div className="hw-knobs">
            <Knob
              label="Quanto"
              value={sc.depth}
              min={0}
              max={1}
              step={0.05}
              defaultValue={SC_DEFAULT.depth}
              display={`-${Math.round(sc.depth * 100)}%`}
              onChange={(v) => set({ depth: Math.round(v * 100) / 100 })}
            />
            <Knob
              label="Durata"
              value={sc.release}
              min={SC_RELEASE[0]}
              max={SC_RELEASE[1]}
              step={0.5}
              defaultValue={SC_DEFAULT.release}
              display={`${sc.release} step`}
              onChange={(v) => set({ release: Math.round(v * 2) / 2 })}
            />
          </div>
          <div className="hw-sc-chans" role="group" aria-label="Canali che si abbassano">
            {SC_TARGETS.filter((c) => channelUsed(project, c)).map((c) => {
              const on = sc.to.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  className="hw-btn hw-btn--small"
                  aria-pressed={on}
                  onClick={() => set({ to: on ? sc.to.filter((x) => x !== c) : SC_TARGETS.filter((x) => x === c || sc.to.includes(x)) })}
                >
                  {channelName(project, c)}
                </button>
              );
            })}
          </div>
          <p className="hw-sc-note">
            Pompaggio forte: Quanto 80–100% e Durata 3–4 step su basso e accordi. Più discreto: 30–50% e 1–2 step. Con la Durata a 4 step
            il suono risale proprio al battito dopo.
          </p>
        </div>
      )}
    </div>
  );
}

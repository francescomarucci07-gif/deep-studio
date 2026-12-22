"use client";

import { useRef } from "react";

// Fader verticale del mixer. Con mouse e tastiera è lo slider del browser. Col dito (schermi touch) sopra c'è uno strato
// che lo rende "relativo", come nelle app DAW sul telefono: si muove solo se lo prendi dal cappuccio e sale o scende di
// quanto muovi il dito. Un tocco sul binario non fa niente: sul telefono il Mixer è lungo e scorrendo la pagina il dito
// finiva su un binario e il volume saltava lì.
const THUMB = 14; // altezza del cappuccio (.hw-fader::-webkit-slider-thumb)
const GRAB = 22; // quanto lontano dal centro del cappuccio il dito lo prende ancora

export function Fader({
  value,
  label,
  title,
  onChange,
  onReset,
}: {
  value: number; // 0–1
  label: string;
  title?: string;
  onChange: (v: number) => void;
  onReset?: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ y: number; v: number; travel: number } | null>(null);
  const snap = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
  return (
    <span className="hw-fader-box">
      <input
        ref={input}
        className="hw-fader"
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={value}
        aria-label={label}
        title={title}
        onDoubleClick={onReset}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span
        className="hw-fader-touch"
        aria-hidden="true"
        onPointerDown={(e) => {
          const r = input.current?.getBoundingClientRect();
          if (!r) return;
          const travel = r.height - THUMB;
          const thumbY = r.top + (1 - value) * travel + THUMB / 2;
          if (Math.abs(e.clientY - thumbY) > GRAB) return; // il binario: niente
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, v: value, travel };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) onChange(snap(d.v + (d.y - e.clientY) / d.travel));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={onReset}
      />
    </span>
  );
}

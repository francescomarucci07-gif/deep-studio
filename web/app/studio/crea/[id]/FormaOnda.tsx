"use client";

// La forma d'onda di un sample nel suo pannello (come Edison in FL): la vedi, e trascini i due bordi per tagliare inizio e
// fine. La parte tagliata fuori resta scura. Disegna dal buffer già scaricato (sample-buffers.ts).
import { useEffect, useRef, useState } from "react";
import { sampleBuffer } from "@/lib/daw/sample-buffers";

export function FormaOnda({
  path,
  durata,
  start,
  end,
  onChange,
  onDone,
}: {
  path: string;
  durata: number;
  start: number;
  end: number; // 0 = fino alla fine
  onChange: (patch: { start?: number; end?: number }) => void;
  onDone: () => void; // a fine trascinamento (per riascoltare)
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pronto, setPronto] = useState(!!sampleBuffer(path));
  const drag = useRef<"start" | "end" | null>(null);
  const fine = end > 0 ? end : durata;

  // il buffer può arrivare dopo l'apertura del pannello: controllo finché c'è
  useEffect(() => {
    if (pronto) return;
    const id = setInterval(() => sampleBuffer(path) && setPronto(true), 200);
    return () => clearInterval(id);
  }, [path, pronto]);

  useEffect(() => {
    const c = ref.current;
    const buf = sampleBuffer(path);
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !buf) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth;
    const h = c.clientHeight;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const data = buf.getChannelData(0);
    const per = data.length / w;
    const mid = h / 2;
    const a = (start / durata) * w;
    const b = (fine / durata) * w;
    for (let x = 0; x < w; x++) {
      let lo = 0;
      let hi = 0;
      const from = Math.floor(x * per);
      const to = Math.min(data.length, Math.floor((x + 1) * per));
      for (let i = from; i < to; i++) {
        const v = data[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      ctx.fillStyle = x >= a && x <= b ? "#9a74e0" : "#3b3456";
      ctx.fillRect(x, mid - hi * mid * 0.95, 1, Math.max(1, (hi - lo) * mid * 0.95));
    }
    // i due bordi del taglio
    ctx.fillStyle = "#6cc3dc";
    ctx.fillRect(Math.min(w - 2, a), 0, 2, h);
    ctx.fillRect(Math.max(0, b - 2), 0, 2, h);
  }, [path, durata, start, fine, pronto]);

  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(durata, ((e.clientX - r.left) / r.width) * durata));
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const t = Math.round(at(e) * 100) / 100;
    if (drag.current === "start") onChange({ start: Math.min(t, fine - 0.02) });
    else {
      const v = Math.max(t, start + 0.02);
      onChange({ end: v >= durata - 0.005 ? 0 : v });
    }
  };

  if (!pronto) return <p className="ds-meta">Carico la forma d&apos;onda…</p>;
  return (
    <canvas
      ref={ref}
      className="ds-onda-sample"
      role="img"
      aria-label="Forma d'onda del sample: trascina i bordi azzurri per tagliare inizio e fine"
      onPointerDown={(e) => {
        const t = at(e);
        // prendo il bordo più vicino al punto toccato
        drag.current = Math.abs(t - start) <= Math.abs(t - fine) ? "start" : "end";
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={() => {
        if (drag.current) onDone();
        drag.current = null;
      }}
    />
  );
}

"use client";

// La forma d'onda dentro la striscia di una clip nella Song: ogni casella (una battuta) disegna il suo pezzo di
// registrazione, così vedi dove canti o suoni. Disegna dal buffer già scaricato (sample-buffers.ts).
import { useEffect, useRef, useState } from "react";
import { barSeconds, type Clip } from "@/lib/daw/project";
import { sampleBuffer } from "@/lib/daw/sample-buffers";

export function ClipOnda({ clip, bar, bpm }: { clip: Clip; bar: number; bpm: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [pronto, setPronto] = useState(!!sampleBuffer(clip.path));

  // il buffer può arrivare dopo: controllo finché c'è
  useEffect(() => {
    if (pronto) return;
    const id = setInterval(() => sampleBuffer(clip.path) && setPronto(true), 300);
    return () => clearInterval(id);
  }, [clip.path, pronto]);

  const { path, start, end, durata, gain } = clip;
  useEffect(() => {
    const c = ref.current;
    const buf = sampleBuffer(path);
    const ctx = c?.getContext("2d");
    if (!c || !ctx || !buf) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // il pezzo della registrazione che suona in questa battuta
    const sec = barSeconds(bpm);
    const t0 = start + (bar - clip.bar) * sec;
    const fine = Math.min(end > 0 ? end : durata, buf.duration);
    const data = buf.getChannelData(0);
    const rate = buf.sampleRate;
    const per = (sec * rate) / w;
    const mid = h / 2;
    const k = Math.min(1.5, Math.max(0.2, gain));
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let x = 0; x < w; x++) {
      const t = t0 + (x / w) * sec;
      if (t >= fine) break;
      const from = Math.floor(t * rate);
      const to = Math.min(data.length, Math.floor(from + per));
      let peak = 0;
      for (let i = from; i < to; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      const y = Math.max(0.5, Math.min(1, peak * k) * (mid - 1));
      ctx.fillRect(x, mid - y, 1, y * 2);
    }
  }, [pronto, path, start, end, durata, gain, bar, clip.bar, bpm]);

  return <canvas ref={ref} className="hw-clip-onda" aria-hidden="true" />;
}

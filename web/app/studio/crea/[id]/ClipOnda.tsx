"use client";

// La forma d'onda dentro la striscia di una clip nella Song: ogni casella (una battuta) disegna il suo pezzo di
// registrazione, così vedi dove canti o suoni. Disegna dal buffer già scaricato (sample-buffers.ts).
import { useEffect, useRef, useState } from "react";
import { barSeconds, clipEnvelope, clipSeconds, type Clip } from "@/lib/daw/project";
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

  const { path, start, end, durata, gain, shift = 0, fadeIn = 0, fadeOut = 0 } = clip;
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
    // il pezzo della registrazione che suona in questa battuta (spostamento e dissolvenze compresi)
    const shape = { ...clip, start, end, durata, gain, shift, fadeIn, fadeOut };
    const sec = barSeconds(bpm);
    const len = Math.min(clipSeconds(shape), buf.duration - start);
    const data = buf.getChannelData(0);
    const rate = buf.sampleRate;
    const per = (sec * rate) / w;
    const mid = h / 2;
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let x = 0; x < w; x++) {
      const pos = (bar - clip.bar) * sec + (x / w) * sec - shift;
      if (pos < 0) continue;
      if (pos >= len) break;
      const from = Math.floor((start + pos) * rate);
      const to = Math.min(data.length, Math.floor(from + per));
      let peak = 0;
      for (let i = from; i < to; i++) {
        const v = Math.abs(data[i]);
        if (v > peak) peak = v;
      }
      const y = Math.max(0.5, Math.min(1, peak * clipEnvelope(shape, pos)) * (mid - 1));
      ctx.fillRect(x, mid - y, 1, y * 2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- disegno quando cambia quello che si vede, non l'oggetto clip
  }, [pronto, path, start, end, durata, gain, shift, fadeIn, fadeOut, bar, clip.bar, bpm]);

  return <canvas ref={ref} className="hw-clip-onda" aria-hidden="true" />;
}

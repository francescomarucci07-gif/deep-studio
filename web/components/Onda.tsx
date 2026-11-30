"use client";

// L'onda della home: tante linee sottili a puntini che si allungano e si accorciano piano, come l'energia di una traccia
// che va avanti, e sopra un paio di curve luminose che ondeggiano. Disegnata su un canvas, lenta e morbida (niente
// passi a scatti). Si ferma quando non si vede (scheda nascosta o pagina scorsa via); chi chiede meno animazioni la vede
// ferma. Solo grafica: niente audio.
import { useEffect, useRef } from "react";

const GAP = 4.5; // px tra una linea e l'altra
const DOT = 1.3; // raggio dei puntini
const STEP = 3.6; // px tra un puntino e l'altro sulla stessa linea

// rumore deterministico per colonna: ogni linea ha un suo carattere
const rand = (i: number) => {
  const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453;
  return x - Math.floor(x);
};

const REST = 0.3; // da ferma l'onda resta lì, bassa e immobile (come un fader abbassato)

// playing = false: l'onda rallenta fino a fermarsi e si abbassa (nei lettori dei link, con Stop); di base suona sempre
export function Onda({
  label = "Una forma d'onda che si muove come una traccia che suona",
  playing = true,
}: {
  label?: string;
  playing?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const playingRef = useRef(playing);
  const wake = useRef<() => void>(() => undefined);
  useEffect(() => {
    playingRef.current = playing;
    wake.current();
  }, [playing]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    // l'orologio dell'onda va avanti solo quanto c'è energia: con Stop rallenta piano fino a fermarsi
    let clock = 4;
    let energy = playingRef.current ? 1 : REST;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // i colori dello studio: rosa ai bordi, viola, azzurro al centro (come le barre di prima)
    const colorAt = (k: number) => {
      // k: 0 = centro, 1 = punta della linea
      if (k < 0.18) return `rgba(108,195,220,${0.95 - k})`;
      if (k < 0.65) return `rgba(166,128,234,${0.92 - k * 0.35})`;
      return `rgba(209,112,143,${0.8 - (k - 0.65) * 1.2})`;
    };

    const draw = (t: number, e: number) => {
      ctx.clearRect(0, 0, w, h);
      const mid = h / 2;
      const cols = Math.ceil(w / GAP);

      // le linee: l'altezza è un insieme di onde lente che viaggiano verso sinistra, più il carattere della colonna
      for (let c = 0; c <= cols; c++) {
        const x = c * GAP;
        const u = x / Math.max(w, 1);
        const swell =
          0.62 +
          0.3 * Math.sin(u * 6.3 + t * 0.55) +
          0.18 * Math.sin(u * 15.7 - t * 0.9 + 1.3) +
          0.12 * Math.sin(u * 2.1 - t * 0.23);
        const jitter = 0.55 + 0.45 * Math.sin(t * (0.6 + rand(c) * 0.9) + rand(c + 99) * 6.28);
        const amp = Math.max(0.08, Math.min(1, swell * (0.55 + 0.6 * rand(c)) * jitter)) * (h * 0.46) * e;
        for (let y = 0; y <= amp; y += STEP) {
          ctx.fillStyle = colorAt(y / (h * 0.46));
          ctx.beginPath();
          ctx.arc(x, mid - y, DOT, 0, Math.PI * 2);
          ctx.arc(x, mid + y, DOT, 0, Math.PI * 2);
          ctx.fill();
        }
        // qualche scintilla sopra e sotto la linea, che appare e scompare
        const spark = Math.sin(t * (1.1 + rand(c + 7)) + rand(c + 31) * 6.28);
        if (spark > 0.75 && e > 0.5) {
          ctx.fillStyle = `rgba(239,233,255,${(spark - 0.75) * 2.4})`;
          const dy = amp + 6 + rand(c + 13) * h * 0.12;
          ctx.beginPath();
          ctx.arc(x, mid - dy, 1.1, 0, Math.PI * 2);
          ctx.arc(x, mid + dy * 0.8, 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // le curve luminose: ondeggiano, crescono e spariscono piano
      ctx.shadowColor = "rgba(180,149,240,0.9)";
      ctx.shadowBlur = 8;
      for (const [k, speed, phase, tint] of [
        [9.5, 0.7, 0, "rgba(239,233,255,0.9)"],
        [5.2, -0.45, 2.1, "rgba(180,149,240,0.8)"],
      ] as const) {
        const life = Math.max(0, Math.sin(t * 0.32 + phase)) * e; // a volte c'è, a volte no
        if (life < 0.05) continue;
        ctx.fillStyle = tint;
        for (let x = 0; x <= w; x += 3) {
          const u = x / Math.max(w, 1);
          const y = mid - Math.sin(u * k + t * speed + phase) * Math.sin(u * Math.PI) * h * 0.32 * life;
          ctx.beginPath();
          ctx.arc(x, y, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const target = playingRef.current ? 1 : REST;
      energy += (target - energy) * Math.min(1, dt * 2.5);
      clock += dt * ((energy - REST) / (1 - REST));
      draw(clock, energy);
      const settled = !playingRef.current && Math.abs(energy - REST) < 0.003;
      if (visible && !still && !settled) raf = requestAnimationFrame(loop);
    };
    const restart = () => {
      cancelAnimationFrame(raf);
      last = performance.now();
      if (visible && !document.hidden && !still) raf = requestAnimationFrame(loop);
    };
    wake.current = restart;

    resize();
    draw(clock, energy); // un primo disegno subito (e l'unico, per chi chiede meno animazioni)
    const ro = new ResizeObserver(() => {
      resize();
      draw(clock, energy);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      restart();
    });
    io.observe(canvas);
    const onHide = () => (document.hidden ? cancelAnimationFrame(raf) : restart());
    document.addEventListener("visibilitychange", onHide);
    restart();
    return () => {
      wake.current = () => undefined;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onHide);
    };
  }, []);

  return <canvas ref={ref} className="ds-onda" role="img" aria-label={label} />;
}

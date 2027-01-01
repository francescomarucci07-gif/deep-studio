"use client";

// Sul telefono la chat del coach sta in fondo alla colonna dello studio (ci porta anche la barra Salti). Quando lo studio
// manda una domanda al coach (Chiedi al coach, Parere…) la pagina scende da sola alla chat, così leggi la risposta;
// la chat si ferma sopra le schede fisse in basso (lezione, consegna, ascolto). Non disegna niente.
import { scorrimento } from "@/lib/movimento";
import { useEffect } from "react";

const NARROW = "(max-width: 999px)";

export function CoachVai({ askId }: { askId?: number }) {
  useEffect(() => {
    const coach = document.querySelector(".console-coach");
    if (!coach) return;
    const root = document.documentElement;
    // nella chat una scheda della lezione "in alto" (quella che lascia liberi i synth sotto il Roll) torna in basso
    const io = new IntersectionObserver(([e]) => root.toggleAttribute("data-coach-qui", e.isIntersecting && e.intersectionRatio > 0.3), {
      threshold: [0, 0.3, 0.6],
    });
    io.observe(coach);
    // --ds-sotto = quanto occupano le schede fisse in basso: padding in fondo alla pagina e margine della chat (globals.css).
    // Le schede cambiano altezza (ridotte, passo dopo): ricontrollo spesso, costa poco
    const t = setInterval(() => {
      if (!window.matchMedia(NARROW).matches) return;
      let up = 0;
      document.querySelectorAll<HTMLElement>(".ds-lesson, .ds-ascolto").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height && r.bottom > innerHeight - 80) up = Math.max(up, innerHeight - r.top);
      });
      root.style.setProperty("--ds-sotto", `${up + 16}px`);
    }, 400);
    return () => {
      root.removeAttribute("data-coach-qui");
      io.disconnect();
      clearInterval(t);
    };
  }, []);

  // una domanda dallo studio: sul telefono si va a leggere la risposta
  useEffect(() => {
    if (askId && window.matchMedia(NARROW).matches) document.querySelector(".console-coach")?.scrollIntoView({ block: "end", behavior: scorrimento() });
  }, [askId]);

  return null;
}

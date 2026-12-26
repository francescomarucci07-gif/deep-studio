"use client";

// Sul telefono lo studio è una colonna lunga (Beat, Roll, Song, Mixer, Auto) e la chat del coach sta in fondo, a più di
// 7000 px dall'inizio. Questo pulsante fisso porta alla chat e, una volta lì, riporta al punto dello studio dove eri.
// Quando lo studio manda una domanda al coach (Chiedi al coach, Parere…) la pagina scende da sola alla chat.
import { useEffect, useRef, useState } from "react";

const NARROW = "(max-width: 999px)";

export function CoachVai({ askId }: { askId?: number }) {
  const [inView, setInView] = useState(false);
  const [lift, setLift] = useState(0); // quanto salire per stare sopra le schede in basso (lezione, consegna, ascolto)
  const back = useRef<number | null>(null);
  const [canBack, setCanBack] = useState(false);

  useEffect(() => {
    const coach = document.querySelector(".console-coach");
    if (!coach) return;
    const io = new IntersectionObserver(
      ([e]) => {
        const qui = e.isIntersecting && e.intersectionRatio > 0.3;
        setInView(qui);
        // nella chat una scheda della lezione "in alto" (quella che lascia liberi i synth sotto il Roll) torna in basso
        document.documentElement.toggleAttribute("data-coach-qui", qui);
      },
      { threshold: [0, 0.3, 0.6] },
    );
    io.observe(coach);
    // le schede fisse in basso cambiano altezza (ridotte, passo dopo): ricontrollo spesso, costa poco
    const t = setInterval(() => {
      if (!window.matchMedia(NARROW).matches) return;
      let up = 0;
      document.querySelectorAll<HTMLElement>(".ds-lesson, .ds-ascolto").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.height && r.bottom > innerHeight - 80 && r.right > innerWidth - 120) up = Math.max(up, innerHeight - r.top);
      });
      setLift(up);
      // la pagina finisce più in basso delle schede e del pulsante: la chat si può sempre portare sopra di loro
      document.documentElement.style.setProperty("--ds-sotto", `${up + 64}px`);
    }, 400);
    return () => {
      document.documentElement.removeAttribute("data-coach-qui");
      io.disconnect();
      clearInterval(t);
    };
  }, []);

  const go = () => {
    back.current = scrollY;
    setCanBack(true);
    document.querySelector(".console-coach")?.scrollIntoView({ block: "end", behavior: "smooth" });
  };

  // una domanda dallo studio: sul telefono si va a leggere la risposta
  useEffect(() => {
    if (askId && window.matchMedia(NARROW).matches) go();
  }, [askId]);

  // uscito dalla chat scorrendo a mano: il "torna" non serve più (solo dopo esserci arrivato, non mentre la pagina scende)
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !inView) {
      back.current = null;
      setCanBack(false);
    }
    was.current = inView;
  }, [inView]);

  if (inView && !canBack) return null;
  return (
    <button
      type="button"
      className="hw-btn hw-coach-vai"
      style={lift ? { bottom: lift + 8 } : undefined}
      onClick={() => {
        if (inView && back.current !== null) scrollTo({ top: back.current, behavior: "smooth" });
        else go();
      }}
    >
      {inView ? "↑ Torna" : "Coach ↓"}
    </button>
  );
}

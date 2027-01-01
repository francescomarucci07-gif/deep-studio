"use client";

// Il tour guidato della prima volta: il coach accompagna tappa per tappa, evidenzia la parte dello studio
// di cui parla e apre lui la vista giusta. Non blocca niente: mentre lo segui puoi già cliccare e provare.
// I testi sono scritti qui (non generati): uguali per tutti, si controllano e non costano token.
import { scorrimento } from "@/lib/movimento";
import { useCallback, useEffect, useState } from "react";
import { preloadVoice, speak, stopSpeaking } from "@/lib/voice-client";
import { DEFAULT_VOICE, isVoice } from "@/lib/voices";

import { TOUR, type TourStep, type TourView } from "@/lib/daw/tour";

export { TOUR };
export type { TourView };
type Step = TourStep;

type Rect = { top: number; left: number; width: number; height: number };
const CARD_W = 360;
const MIN_SIDE = 270; // di fianco la scheda può stringersi fino a qui
const PAD = 8; // margine dell'evidenziazione intorno alla parte

export function Tour({
  onView,
  onCoach,
  onClose,
}: {
  onView: (v: TourView) => void;
  onCoach: () => void;
  onClose: () => void;
}) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const step = TOUR[i];
  // "tappa N di M" conta solo le tappe di questo schermo (sul telefono niente pagine, sul computer niente dito)
  const visible = typeof window === "undefined" ? TOUR : TOUR.filter(shown);
  const count = { pos: Math.max(1, visible.indexOf(step) + 1), total: visible.length };
  const last = i === TOUR.length - 1;

  // la vista giusta per la tappa, poi la parte da evidenziare portata sullo schermo
  useEffect(() => {
    if (step.view) onView(step.view);
    if (step.coach) onCoach();
    const t = setTimeout(() => {
      const el = step.target ? document.querySelector<HTMLElement>(step.target) : null;
      if (!el) return;
      if (!inBasso()) el.scrollIntoView({ block: "nearest", behavior: scorrimento() });
      else {
        // in cima, ma sotto la barra fissa del telefono (▶ Beat Roll…): prima finiva lì sotto e il riquadro evidenziava la barra
        const barra = document.querySelector(".hw-salti")?.getBoundingClientRect();
        const sopra = barra && barra.height > 0 ? barra.height + 12 : 12;
        window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - sopra), behavior: scorrimento() });
      }
    }, 60);
    return () => clearTimeout(t);
  }, [i, step, onView, onCoach]);

  // la voce della tappa dopo si prepara mentre leggi questa: quando premi Avanti parte subito
  useEffect(() => {
    if (voiceOn && i + 1 < TOUR.length) preloadVoice(TOUR[i + 1].text, voiceId());
  }, [i, voiceOn]);

  // la posizione si aggiorna mentre la pagina si muove (scroll, finestra ridimensionata, vista che cambia)
  useEffect(() => {
    const measure = () => {
      const el = step.target ? document.querySelector<HTMLElement>(step.target) : null;
      const r = el?.getBoundingClientRect();
      setRect(r && r.width > 0 && r.height > 0 ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    };
    measure();
    const id = setInterval(measure, 150);
    return () => clearInterval(id);
  }, [step]);

  const go = useCallback(
    (n: number) => {
      // salta le tappe di parti che su questo schermo non ci sono (sul telefono non ci sono le pagine)
      const dir = n >= i ? 1 : -1;
      let next = Math.max(0, Math.min(TOUR.length - 1, n));
      while (next > 0 && next < TOUR.length - 1 && !shown(TOUR[next])) next += dir;
      setI(next);
      // la voce parte dopo un clic: i browser non lasciano suonare l'audio senza un gesto dell'utente
      if (voiceOn) void speak(TOUR[next].text, voiceId());
    },
    [voiceOn, i],
  );
  const close = useCallback(() => {
    stopSpeaking();
    onClose();
  }, [onClose]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      stopSpeaking();
    };
  }, [close]);

  return (
    <>
      {rect ? (
        <div
          className="ds-tour-spot"
          aria-hidden="true"
          style={{ top: rect.top - PAD, left: rect.left - PAD, width: rect.width + 2 * PAD, height: rect.height + 2 * PAD }}
        />
      ) : (
        <div className="ds-tour-dim" aria-hidden="true" />
      )}
      <div className="ds-tour-card" role="dialog" aria-modal="false" aria-labelledby="ds-tour-title" style={cardPlace(rect)}>
        <div className="ds-tour-head">
          <span className="ds-tour-who">Coach · tappa {count.pos} di {count.total}</span>
          <button type="button" className="ds-tour-x" aria-label="Chiudi il tour" onClick={close}>
            ✕
          </button>
        </div>
        <h2 id="ds-tour-title" className="ds-tour-title">
          {step.title}
        </h2>
        <p className="ds-tour-text">{step.text}</p>
        <div className="ds-tour-dots" aria-hidden="true">
          {visible.map((t) => (
            <span key={t.title} data-on={t === step} />
          ))}
        </div>
        <div className="ds-tour-actions">
          <button
            type="button"
            className="hw-btn hw-btn--small"
            aria-pressed={voiceOn}
            title="Il coach legge le spiegazioni ad alta voce"
            onClick={() => {
              if (voiceOn) stopSpeaking();
              else void speak(step.text, voiceId());
              setVoiceOn(!voiceOn);
            }}
          >
            <span className="hw-btn-led" />
            Voce
          </button>
          <span className="ds-tour-grow" />
          {i === 0 ? (
            <button type="button" className="hw-btn hw-btn--small" onClick={close}>
              Salta
            </button>
          ) : (
            <button type="button" className="hw-btn hw-btn--small" onClick={() => go(i - 1)}>
              Indietro
            </button>
          )}
          <button type="button" className="hw-btn hw-btn--small ds-tour-next" onClick={() => (last ? close() : go(i + 1))}>
            {i === 0 ? "Iniziamo" : last ? "Fine" : "Avanti"}
          </button>
        </div>
      </div>
    </>
  );
}

// la tappa vale su questo schermo? (stessa soglia della console a pagine)
function shown(s: Step) {
  const wide = window.matchMedia("(min-width: 1000px)").matches;
  return s.wide ? wide : s.narrow ? !wide : true;
}

// la voce scelta per il coach (stessa scelta della chat), se c'è
function voiceId() {
  try {
    const v = localStorage.getItem("ds-coach-voce-id");
    return v === "browser" || isVoice(v) ? v : DEFAULT_VOICE;
  } catch {
    return DEFAULT_VOICE;
  }
}

// Telefono, o schermo basso (un portatile con lo zoom al 200% è circa 683×384): la scheda va in basso, larga quanto lo
// schermo, e la parte evidenziata sale in cima. Accanto alla parte, larga 360 px, coprirebbe quasi tutto.
const inBasso = () => window.innerWidth < 640 || window.innerHeight < 500;

// La scheda accanto alla parte evidenziata: sotto, sopra, di fianco (anche più stretta), altrimenti nell'angolo
// in basso a destra della parte. Mai nel mezzo: coprirebbe proprio quello di cui parla il coach.
function cardPlace(r: Rect | null): React.CSSProperties {
  if (typeof window === "undefined" || !r) return { top: "50%", left: "50%", transform: "translate(-50%, -50%)" };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (inBasso()) return { left: 12, right: 12, bottom: 12, width: "auto" }; // telefono o schermo basso: in basso
  const w = Math.min(CARD_W, vw - 24);
  const h = 290; // altezza indicativa della scheda
  const gap = PAD + 12;
  const clampX = (x: number, cw = w) => Math.max(12, Math.min(vw - cw - 12, x));
  const clampY = (y: number) => Math.max(12, Math.min(vh - h - 12, y));
  if (r.top + r.height + gap + h < vh) return { top: r.top + r.height + gap, left: clampX(r.left), width: w };
  if (r.top - gap - h > 0) return { top: r.top - gap - h, left: clampX(r.left), width: w };
  const right = vw - (r.left + r.width + gap) - 12;
  if (right >= MIN_SIDE) return { top: clampY(r.top + 40), left: r.left + r.width + gap, width: Math.min(CARD_W, right) };
  const left = r.left - gap - 12;
  if (left >= MIN_SIDE) {
    const cw = Math.min(CARD_W, left);
    return { top: clampY(r.top + 40), left: r.left - gap - cw, width: cw };
  }
  return { top: clampY(r.top + r.height - h - 16), left: clampX(r.left + r.width - w - 16), width: w };
}

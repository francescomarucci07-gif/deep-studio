"use client";

// Il pannello "Tasti rapidi" (tasto ? o pulsante ⌨ nella barra delle viste, solo sul computer): le scorciatoie vere dello
// studio, divise per vista. I pad vengono da PADS, così se cambia un tasto il pannello lo sa già.
import { useEffect, useState } from "react";
import { PADS, VIEWS } from "./ui";
import { useDialogo } from "@/components/useDialogo";

type Riga = [tasti: string, cosa: string];

export function TastiRapidi({ onClose }: { onClose: () => void }) {
  const dlg = useDialogo();
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const C = mac ? "⌘" : "Ctrl";
  const M = mac ? "⇧" : "Maiusc";
  const A = mac ? "⌥" : "Alt";
  const copia: Riga[] = [
    [`${C}+C`, "copia"],
    [`${C}+V`, "incolla dalla prima battuta selezionata"],
    [`${C}+D`, "duplica subito dopo"],
    ["Canc", "cancella"],
    ["Esc", "togli la selezione"],
  ];
  const gruppi: { titolo: string; righe: Riga[]; nota?: string; fila?: boolean }[] = [
    {
      titolo: "Ovunque",
      righe: [
        ["Spazio", "Play / Stop"],
        [`1–${VIEWS.length}`, VIEWS.map((v) => v.label).join(", ")],
        [`${C}+Z`, "annulla"],
        [`${C}+Y  ·  ${C}+${M}+Z`, "ripeti"],
        ["?", "questo pannello"],
      ],
    },
    {
      titolo: "Pad (fuori dal Roll)",
      righe: PADS.map((p) => [p.key.toUpperCase(), p.label] as Riga),
      fila: true,
      nota: "Con REC acceso il colpo si scrive nel pattern.",
    },
    {
      titolo: "Roll",
      righe: [
        ["Z S X D C V G B H N J M", "una ottava di note (S D G H J sono i tasti neri)"],
        ["Q 2 W 3 E R 5 T 6 Y 7 U", "l'ottava sopra"],
        [`${C} o ${M} + trascina`, "seleziona le note"],
        ["← →  ·  ↑ ↓", "sposta la selezione: uno step · un semitono"],
        [`${M} + frecce`, "di un battito · di un'ottava"],
        [`${C}+C / X / V / D`, "copia, taglia, incolla, duplica"],
        [`${C}+A`, "seleziona tutto"],
        ["Canc  ·  Esc", "cancella · togli la selezione"],
      ],
      nota: "Nel Roll le lettere suonano: i pad e i numeri delle viste tornano nelle altre viste.",
    },
    {
      titolo: "Song",
      righe: [[`${C}+clic  ·  ${M}+clic`, "inizia · allunga la selezione delle battute"], ...copia],
    },
    {
      titolo: "Auto",
      righe: [
        ["clic sui numeri", "seleziona battute (anche trascinando)"],
        [`${M}+clic`, "allunga la selezione fino a lì"],
        [`${A} + trascina`, "piega il tratto (come ◠ Curva)"],
        ...copia,
      ],
    },
    {
      titolo: "Mixer e Beat",
      righe: [
        [`${C}+clic su S`, "Solo su più canali insieme"],
        ["Tab, frecce, Invio", "griglie di Beat, Roll, Song, Auto: vai e metti; Maiusc+Invio seleziona"],
      ],
    },
  ];
  return (
    <div className="ds-report-back" onClick={onClose}>
      <div className="ds-report ds-tasti" ref={dlg} role="dialog" aria-modal="true" aria-labelledby="ds-tasti-title" onClick={(e) => e.stopPropagation()}>
        <div className="ds-tour-head">
          <h2 id="ds-tasti-title" className="ds-tour-title">
            Tasti rapidi
          </h2>
          <button type="button" className="ds-tour-x" aria-label="Chiudi" onClick={onClose} autoFocus>
            ✕
          </button>
        </div>
        <div className="ds-tasti-grid">
          {gruppi.map((g) => (
            <section key={g.titolo} aria-label={g.titolo}>
              <h3 className="ds-tasti-head">{g.titolo}</h3>
              <dl data-fila={g.fila || undefined}>
                {g.righe.map(([t, c]) => (
                  <div key={t + c}>
                    <dt>
                      <kbd>{t}</kbd>
                    </dt>
                    <dd>{c}</dd>
                  </div>
                ))}
              </dl>
              {g.nota && <p className="ds-tasti-nota">{g.nota}</p>}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

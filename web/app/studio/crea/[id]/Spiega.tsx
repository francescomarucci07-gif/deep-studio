"use client";

// Le spiegazioni lunghe sotto una vista (Song, Auto). Sul telefono la colonna è già lunga: restano su tre righe con
// "Leggi tutto" sotto, e un tocco le apre; sul computer si vedono intere (il pulsante non c'è, CSS .hw-spiega).
import { useState, type ReactNode } from "react";

export function Spiega({ children }: { children: ReactNode }) {
  const [tutta, setTutta] = useState(false);
  return (
    <div className="hw-spiega" data-tutta={tutta}>
      <p className="hw-hint">{children}</p>
      <button type="button" className="hw-spiega-altro" aria-expanded={tutta} onClick={() => setTutta(!tutta)}>
        {tutta ? "Meno ▴" : "Leggi tutto ▾"}
      </button>
    </div>
  );
}

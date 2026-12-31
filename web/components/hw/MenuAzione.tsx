"use client";

// Un menu a tendina che fa un'azione appena scegli (Filtro… nella Song, Forma… in Auto, il plugin di uno slot nel Mixer).
// Col mouse: scegli e si applica, come prima. Da tastiera un <select> normale applicherebbe già alla prima freccia (Filtro…
// metteva subito il Build e tornava a riposo, e le altre voci non si raggiungevano; nello slot ogni freccia sostituiva il
// plugin e se ne perdevano regolazioni e automazioni): qui le frecce scorrono le voci, Invio applica, Esc lascia com'era.

import { useRef, useState } from "react";

const SCORRE = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

type Voce = { value: string; label: string };

export function MenuAzione({
  vuoto,
  voci = [],
  gruppi,
  valore = "",
  onScegli,
  id,
  className,
  disabled,
  title,
  "aria-label": ariaLabel,
}: {
  vuoto: string; // la voce con valore "" ("Filtro…", "+ aggiungi plugin")
  voci?: Voce[];
  gruppi?: { label: string; voci: Voce[] }[]; // voci divise in gruppi (<optgroup>)
  valore?: string; // quello che c'è adesso: a riposo il menu mostra questo
  onScegli: (value: string) => void; // solo se la scelta è diversa da valore
  id?: string;
  className?: string;
  disabled?: boolean;
  title?: string;
  "aria-label"?: string;
}) {
  const [scelta, setScelta] = useState<string | null>(null); // null = a riposo
  const tastiera = useRef(false);
  const riposo = () => {
    tastiera.current = false;
    setScelta(null);
  };
  const applica = (v: string) => {
    riposo();
    if (v !== valore) onScegli(v);
  };
  const opzioni = (vs: Voce[]) =>
    vs.map((v) => (
      <option key={v.value} value={v.value}>
        {v.label}
      </option>
    ));
  return (
    <select
      id={id}
      className={className}
      value={scelta ?? valore}
      disabled={disabled}
      aria-label={ariaLabel}
      title={`${title ? `${title}. ` : ""}Da tastiera: frecce per scegliere, Invio per applicare, Esc per lasciare com'era`}
      onPointerDown={() => (tastiera.current = false)}
      onKeyDown={(e) => {
        // frecce, o una lettera (il select salta alla voce che inizia così)
        if ((SCORRE.has(e.key) || (e.key.length === 1 && e.key !== " ")) && !e.altKey && !e.ctrlKey && !e.metaKey) tastiera.current = true;
        else if (e.key === "Enter" && scelta !== null) {
          e.preventDefault();
          applica(scelta);
        } else if (e.key === "Escape" && scelta !== null) {
          e.stopPropagation(); // la vista non deve anche togliere la selezione
          riposo();
        }
      }}
      onChange={(e) => (tastiera.current ? setScelta(e.target.value) : applica(e.target.value))}
      onBlur={riposo}
    >
      <option value="">{vuoto}</option>
      {opzioni(voci)}
      {gruppi?.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {opzioni(g.voci)}
        </optgroup>
      ))}
    </select>
  );
}

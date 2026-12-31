"use client";

// Un menu a tendina che fa un'azione (Filtro… nella Song, Forma… in Auto) invece di tenere un valore.
// Col mouse: scegli e si applica, come prima. Da tastiera un <select> normale applicherebbe già alla prima freccia
// (e tornando su "Filtro…" non si arriverebbe mai alle altre voci): qui le frecce scorrono le voci, Invio applica,
// Esc torna indietro senza fare niente.

import { useRef, useState } from "react";

const SCORRE = new Set([
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
]);

export function MenuAzione({
  vuoto,
  voci,
  onScegli,
  className,
  disabled,
  title,
  "aria-label": ariaLabel,
}: {
  vuoto: string; // la voce che si vede a riposo ("Filtro…")
  voci: { value: string; label: string }[];
  onScegli: (value: string) => void;
  className?: string;
  disabled?: boolean;
  title?: string;
  "aria-label": string;
}) {
  const [scelta, setScelta] = useState("");
  const tastiera = useRef(false);
  const applica = (v: string) => {
    tastiera.current = false;
    setScelta("");
    if (v) onScegli(v);
  };
  return (
    <select
      className={className}
      value={scelta}
      disabled={disabled}
      aria-label={ariaLabel}
      title={
        title
          ? `${title}. Da tastiera: frecce per scegliere, Invio per applicare`
          : undefined
      }
      onPointerDown={() => (tastiera.current = false)}
      onKeyDown={(e) => {
        // frecce, o una lettera (il select salta alla voce che inizia così)
        if (
          (SCORRE.has(e.key) || (e.key.length === 1 && e.key !== " ")) &&
          !e.altKey &&
          !e.ctrlKey &&
          !e.metaKey
        )
          tastiera.current = true;
        else if (e.key === "Enter" && scelta) {
          e.preventDefault();
          applica(scelta);
        } else if (e.key === "Escape" && scelta) {
          e.stopPropagation(); // la vista non deve anche togliere la selezione
          tastiera.current = false;
          setScelta("");
        }
      }}
      onChange={(e) =>
        tastiera.current ? setScelta(e.target.value) : applica(e.target.value)
      }
      onBlur={() => {
        tastiera.current = false;
        setScelta("");
      }}
    >
      <option value="">{vuoto}</option>
      {voci.map((v) => (
        <option key={v.value} value={v.value}>
          {v.label}
        </option>
      ))}
    </select>
  );
}

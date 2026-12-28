"use client";

// Copia negli appunti il link di un esercizio (/esercizio/<codice>), dalla pagina Il tuo studio.
import { useState } from "react";

export function CopiaLink({ path }: { path: string }) {
  const [fatto, setFatto] = useState(false);
  const copia = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setFatto(true);
      setTimeout(() => setFatto(false), 2000);
    } catch {
      window.prompt("Copia il link:", `${window.location.origin}${path}`); // senza permesso per gli appunti
    }
  };
  return (
    <button type="button" className="ds-pad ds-pad--small" onClick={() => void copia()}>
      {fatto ? "✓ Copiato" : "Copia il link"}
    </button>
  );
}

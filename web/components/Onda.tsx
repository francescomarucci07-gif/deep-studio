// L'onda della home: la forma d'onda di una traccia house finta che scorre come in un player (la testina sta al centro,
// a sinistra la parte già suonata). Solo CSS: niente audio né librerie, e chi chiede meno animazioni la vede ferma.
// La traccia: intro piano, build che cresce, drop pieno, break; un colpo di kick a ogni battito.

const BARS = 128; // barre per giro; il giro è ripetuto due volte di fila, così lo scorrimento non ha salti

function envelope(i: number) {
  const t = i / BARS;
  if (t < 0.2) return 0.3 + t; // intro
  if (t < 0.45) return 0.5 + (t - 0.2) * 1.6; // build
  if (t < 0.8) return 0.95; // drop
  return 0.95 - (t - 0.8) * 3; // break, poi si ricomincia
}

// rumore deterministico: stessa onda a ogni visita (e sul server come nel browser)
const noise = (i: number) => {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

const HEIGHTS = Array.from({ length: BARS }, (_, i) => {
  const kick = i % 4 === 0 ? 1 : i % 4 === 2 ? 0.75 : 0.55; // il kick sul battito, l'hi-hat in levare
  const h = envelope(i) * kick * (0.78 + noise(i) * 0.22);
  return Math.round(Math.max(0.08, Math.min(1, h)) * 100);
});

export function Onda({ label = "La forma d'onda di una traccia che suona" }: { label?: string }) {
  return (
    <div className="ds-onda" role="img" aria-label={label}>
      <div className="ds-onda-track">
        {[...HEIGHTS, ...HEIGHTS].map((h, i) => (
          <span key={i} style={{ height: `${h}%` }} />
        ))}
      </div>
      <span className="ds-onda-head" aria-hidden="true" />
    </div>
  );
}

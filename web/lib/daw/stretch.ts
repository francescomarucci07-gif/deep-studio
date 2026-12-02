// Time-stretch WSOLA (Waveform Similarity Overlap-Add): cambia la durata di un suono senza cambiarne il tono. Taglio il
// suono in finestre di 40 ms che si sovrappongono a metà; per allungarlo le rimetto più distanti di come le prendo, per
// accorciarlo più vicine. Ogni finestra la prendo nel punto (entro ±6 ms da dove "dovrebbe" stare) che somiglia di più
// alla continuazione di quella prima: così le onde combaciano e non si sentono cuciture. Buono su voci e loop corti; su
// suoni molto percussivi può sbavare un po' gli attacchi.

const WIN_S = 0.04;
const TOL_S = 0.006;

// factor = durata nuova / durata vecchia (2 = il doppio, 0.5 = la metà)
export function wsola(x: Float32Array, factor: number, rate = 44100): Float32Array {
  const L = Math.max(1, Math.round(x.length * factor));
  if (Math.abs(factor - 1) < 0.001) return x.slice();
  const N = Math.max(64, Math.round(rate * WIN_S) & ~1);
  if (x.length < N * 2) {
    // troppo corto per le finestre: allungo/accorcio leggendo più piano o più veloce (come il resample)
    const out = new Float32Array(L);
    for (let i = 0; i < L; i++) {
      const p = (i / L) * x.length;
      const a = Math.floor(p);
      out[i] = (x[a] ?? 0) * (1 - (p - a)) + (x[a + 1] ?? 0) * (p - a);
    }
    return out;
  }
  const Hs = N / 2; // passo di uscita
  const Ha = Hs / factor; // passo di lettura
  const tol = Math.round(rate * TOL_S);
  const w = new Float32Array(N);
  for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const y = new Float32Array(L + N);
  const ws = new Float32Array(L + N);
  const add = (pos: number, at: number) => {
    for (let i = 0; i < N; i++) {
      y[at + i] += x[pos + i] * w[i];
      ws[at + i] += w[i];
    }
  };
  const last = x.length - N;
  add(0, 0);
  let prev = 0;
  for (let k = 1; k * Hs < L; k++) {
    const at = k * Hs;
    const nominal = Math.round(k * Ha);
    const natural = prev + Hs; // dove continuerebbe la finestra di prima
    if (natural > last || nominal - tol > last) break;
    // cerco lo spostamento che somiglia di più alla continuazione naturale (correlazione su metà finestra, un campione su 4)
    let best = Math.min(Math.max(nominal, 0), last);
    let bestScore = -Infinity;
    for (let d = -tol; d <= tol; d++) {
      const pos = nominal + d;
      if (pos < 0 || pos > last) continue;
      let s = 0;
      for (let i = 0; i < Hs; i += 4) s += x[natural + i] * x[pos + i];
      if (s > bestScore) {
        bestScore = s;
        best = pos;
      }
    }
    add(best, at);
    prev = best;
  }
  const out = new Float32Array(L);
  for (let i = 0; i < L; i++) out[i] = ws[i] > 1e-3 ? y[i] / ws[i] : y[i];
  return out;
}

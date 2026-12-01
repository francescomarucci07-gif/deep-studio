// I sample già scaricati e decodificati, per percorso nel bucket (<utente>/<id>.wav). Il motore (graph.ts) li legge da
// qui mentre suona; li riempie sample-cache.ts. Un AudioBuffer si può usare in qualsiasi AudioContext: lo stesso file
// serve allo studio dal vivo e all'export (OfflineAudioContext).
const bufs = new Map<string, AudioBuffer>();
export const sampleBuffer = (path: string) => bufs.get(path);
export const setSampleBuffer = (path: string, buf: AudioBuffer) => void bufs.set(path, buf);

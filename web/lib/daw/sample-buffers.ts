// I sample già scaricati e decodificati, per percorso nel bucket (<utente>/<id>.mp3 o .wav). Il motore (graph.ts) li legge da
// qui mentre suona; li riempie sample-cache.ts. Un AudioBuffer si può usare in qualsiasi AudioContext: lo stesso file
// serve allo studio dal vivo e all'export (OfflineAudioContext).
const bufs = new Map<string, AudioBuffer>();
export const sampleBuffer = (path: string) => bufs.get(path);
export const setSampleBuffer = (path: string, buf: AudioBuffer) => void bufs.set(path, buf);

// i pezzi già allungati con lo stretch (chiave: stretchKey in project.ts)
const stretched = new Map<string, AudioBuffer>();
export const stretchedBuffer = (key: string) => stretched.get(key);
export const setStretchedBuffer = (key: string, buf: AudioBuffer) => void stretched.set(key, buf);

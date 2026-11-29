// Le frasi fisse del coach (tour, lezioni, saluto): sempre uguali, quindi la loro voce si prepara una volta sola e poi
// resta in cache su Vercel, come un sample già stampato. Il browser le chiede con un codice corto (hash del testo):
// /api/voce?f=<codice>&v=<voce>. Il server accetta solo codici di questa lista, così nessuno può fargli leggere altro.
import { plainText } from "@/lib/coach/text";
import { LESSONS } from "@/lib/daw/lessons";
import { TOUR } from "@/lib/daw/tour";

export const GREETING = "Ciao, sono il tuo coach. Facciamo musica.";
// cambiarlo rifà tutte le voci in cache (es. se cambia il modello di ElevenLabs)
export const VOICE_CACHE_VERSION = 1;

// FNV-1a a 32 bit: corto e uguale nel browser e sul server
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

const FIXED = [GREETING, ...TOUR.map((s) => s.text), ...LESSONS.flatMap((l) => [l.intro, l.outro, ...l.steps.map((s) => s.text)])].map(plainText);
const BY_ID = new Map(FIXED.map((t) => [hash(t), t]));

// il codice di una frase fissa (già ripulita con plainText), o null se è una frase nuova (es. una risposta della chat)
export function fixedVoiceId(clean: string): string | null {
  const id = hash(clean);
  return BY_ID.get(id) === clean ? id : null;
}
export const fixedVoiceText = (id: string) => BY_ID.get(id) ?? null;
export const fixedVoiceUrl = (id: string, voice: string) => `/api/voce?f=${id}&v=${encodeURIComponent(voice)}&c=${VOICE_CACHE_VERSION}`;
export const fixedVoiceCount = () => BY_ID.size;

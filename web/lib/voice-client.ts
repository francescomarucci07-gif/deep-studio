"use client";

import { plainText } from "@/lib/coach/text";
import { fixedVoiceId, fixedVoiceUrl } from "@/lib/voice-texts";

// La voce del coach, una frase alla volta e sempre la stessa voce.
// - Frasi fisse (tour, lezioni, saluto): l'audio arriva da /api/voce?f=… ed è in cache su Vercel, e il lettore lo suona
//   mentre arriva. Si può preparare prima (preloadVoice) la frase che verrà dopo.
// - Frasi nuove (le risposte della chat): POST a /api/voce, poi si suona.
// - Un solo lettore audio, sbloccato al primo tocco sullo schermo: sul telefono il browser non blocca più l'audio che
//   parte dopo un'attesa (prima, quando lo bloccava, si sentiva la voce del browser al posto di quella del coach).
// - La voce del browser si usa solo se l'hai scelta o se ElevenLabs non è configurato, mai a metà.
// Ogni frase ha un numero (turn): se nel frattempo ne è partita un'altra, o qualcuno ha premuto stop, quella vecchia
// non suona più (e il suo download si interrompe).
let player: HTMLAudioElement | null = null;
let pending: AbortController | null = null;
let blobUrl: string | null = null;
let turn = 0;
let unlocked = false;
let elevenAvailable = true; // diventa false al primo 503 (chiave mancante): da lì in poi voce del browser

const SILENCE =
  "data:audio/wav;base64,UklGRmQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YUAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

function getPlayer() {
  if (!player) {
    player = new Audio();
    player.preload = "auto";
  }
  return player;
}

// Al primo tocco: il lettore suona un attimo di silenzio, così il browser lo considera "avviato dall'utente" e lo lascia
// suonare anche dopo (quando la voce arriva dalla rete).
export function unlockVoice() {
  const p = getPlayer();
  if (unlocked || !p.paused) return;
  unlocked = true;
  p.src = SILENCE;
  p.play().catch((e: unknown) => {
    if ((e as { name?: string })?.name !== "AbortError") unlocked = false;
  });
}
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("pointerdown", unlockVoice, { capture: true });
  window.addEventListener("keydown", unlockVoice, { capture: true });
}

export function stopSpeaking() {
  turn++;
  pending?.abort();
  pending = null;
  player?.pause();
  if (blobUrl) {
    URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
}

function browserSpeak(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "it-IT";
  // la voce italiana migliore che il sistema offre (quelle "Google" o "Natural" sono le meno robotiche)
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("it"));
  u.voice = voices.find((v) => /natural|google|neural/i.test(v.name)) ?? voices[0] ?? null;
  window.speechSynthesis.speak(u);
}

// suona src sul lettore unico; false se non parte (rete, file, browser che blocca)
async function play(src: string, mine: number) {
  if (mine !== turn) return false;
  const p = getPlayer();
  p.src = src;
  try {
    await p.play();
    return true;
  } catch {
    return false;
  }
}

// Prepara la voce di una frase fissa che verrà dopo (la tappa successiva del tour, il passo dopo di una lezione): la
// scarica in anticipo, così quando arriva il suo turno parte subito. Le frasi nuove no: costerebbero anche se non servono.
export function preloadVoice(text: string, voice: string) {
  if (voice === "browser" || !elevenAvailable) return;
  const id = fixedVoiceId(plainText(text));
  if (id) void fetch(fixedVoiceUrl(id, voice)).catch(() => undefined);
}

export async function speak(text: string, voice: string) {
  stopSpeaking();
  const mine = turn;
  const clean = plainText(text);
  if (!clean) return;
  if (voice === "browser" || !elevenAvailable) {
    browserSpeak(clean);
    return;
  }

  const fixed = fixedVoiceId(clean);
  if (fixed && (await play(fixedVoiceUrl(fixed, voice), mine))) return;
  if (mine !== turn) return;

  // una frase nuova (o la frase fissa non è partita): la chiedo al server e la suono quando è arrivata
  const ctrl = new AbortController();
  pending = ctrl;
  try {
    const res = await fetch("/api/voce", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean, voice }),
      signal: ctrl.signal,
    });
    if (res.status === 503) {
      elevenAvailable = false; // ElevenLabs non configurato: voce del browser, da ora in poi sempre quella
      if (mine === turn) browserSpeak(clean);
      return;
    }
    if (!res.ok) throw new Error(`voce ${res.status}`);
    const blob = await res.blob();
    if (mine !== turn) return; // nel frattempo è partita un'altra frase (o stop): questa non suona più
    pending = null;
    blobUrl = URL.createObjectURL(blob);
    if (!(await play(blobUrl, mine)) && mine === turn) console.warn("voce: il browser non ha fatto partire l'audio");
  } catch (e) {
    // interrotta apposta o rete giù: meglio il silenzio di un'altra voce a metà
    if (mine === turn) console.warn("voce non disponibile", e);
  }
}

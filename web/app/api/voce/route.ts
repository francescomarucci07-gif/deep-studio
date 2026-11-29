import { NextResponse, type NextRequest } from "next/server";
import { plainText } from "@/lib/coach/text";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_VOICE, isVoice } from "@/lib/voices";
import { fixedVoiceText } from "@/lib/voice-texts";

// La voce del coach: il testo va a ElevenLabs dal server, così la chiave non arriva mai al browser.
export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_CHARS = 1500; // ElevenLabs si paga a caratteri: le risposte del coach stanno molto sotto

function eleven(key: string, voice: string, text: string) {
  return fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/stream?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": key, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5" }),
  });
}

// Le frasi fisse (tour, lezioni, saluto: lib/voice-texts.ts): GET con il codice della frase. La risposta resta nella cache
// di Vercel per un anno (s-maxage): ElevenLabs la genera una volta per voce, poi parte subito per tutti. Niente login:
// il server legge solo frasi della lista, quindi il costo ha un tetto (frasi × voci).
export async function GET(request: NextRequest) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "Voce ElevenLabs non configurata." }, { status: 503 });
  const p = request.nextUrl.searchParams;
  const text = fixedVoiceText(p.get("f") ?? "");
  if (!text) return NextResponse.json({ error: "Frase sconosciuta." }, { status: 404 });
  const v = p.get("v");
  const voice = isVoice(v) ? v : process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE;
  const res = await eleven(key, voice, text);
  if (!res.ok || !res.body) {
    console.error("voce fissa", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return NextResponse.json({ error: "ElevenLabs non risponde." }, { status: 502 });
  }
  console.log("voce fissa", { voice, chars: text.length }); // costo: solo quando la cache è vuota
  return new Response(res.body, {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400, s-maxage=31536000, immutable" },
  });
}

export async function POST(request: NextRequest) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) return NextResponse.json({ error: "Voce ElevenLabs non configurata." }, { status: 503 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Rientra da /accedi." }, { status: 401 });

  const body = (await request.json().catch(() => ({}))) as { text?: string; voice?: string };
  const text = plainText(body.text ?? "").slice(0, MAX_CHARS);
  if (!text) return NextResponse.json({ error: "Niente da leggere." }, { status: 400 });
  const voice = isVoice(body.voice) ? body.voice : process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE;

  const res = await eleven(key, voice, text);
  if (!res.ok || !res.body) {
    console.error("voce", res.status, (await res.text().catch(() => "")).slice(0, 300));
    return NextResponse.json({ error: "ElevenLabs non risponde." }, { status: 502 });
  }
  console.log("voce", { user: user.id, voice, chars: text.length }); // costo: si paga a caratteri

  return new Response(res.body, { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" } });
}

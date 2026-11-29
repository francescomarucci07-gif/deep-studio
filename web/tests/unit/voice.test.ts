// La voce del coach: una frase alla volta, sempre la stessa voce, e le frasi fisse (tour, lezioni) dalla cache.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { plainText } from "@/lib/coach/text";
import { LESSONS } from "@/lib/daw/lessons";
import { TOUR } from "@/lib/daw/tour";
import { fixedVoiceCount, fixedVoiceId, fixedVoiceText, GREETING } from "@/lib/voice-texts";

let played: string[]; // le src che hanno suonato davvero
let browser: string[]; // le frasi dette dalla voce del browser
let posts: { text: string; resolve: (r: unknown) => void }[];
let aborted: number;
let blockPlay: (src: string) => boolean; // true = il browser rifiuta di suonare quella src

beforeEach(() => {
  vi.resetModules();
  played = [];
  browser = [];
  posts = [];
  aborted = 0;
  blockPlay = () => false;
  vi.stubGlobal("window", {
    addEventListener: () => undefined,
    speechSynthesis: { cancel: () => undefined, speak: (u: { text: string }) => browser.push(u.text), getVoices: () => [] },
  });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      lang = "";
      voice = null;
      constructor(public text: string) {}
    },
  );
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => `blob:${(b as unknown as { text: string }).text}`);
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
  vi.stubGlobal(
    "Audio",
    class {
      paused = true;
      src = "";
      preload = "";
      async play() {
        const src = this.src;
        if (blockPlay(src)) throw new Error("NotAllowedError");
        this.paused = false;
        played.push(src);
      }
      pause() {
        this.paused = true;
      }
    },
  );
  // le richieste POST a /api/voce restano in attesa finché il test non le fa arrivare
  vi.stubGlobal("fetch", (url: string, init?: { body: string; signal: AbortSignal }) => {
    if (!init) return Promise.resolve({ ok: true }); // preload di una frase fissa
    return new Promise((resolve, reject) => {
      init.signal.addEventListener("abort", () => {
        aborted++;
        reject(new DOMException("aborted", "AbortError"));
      });
      posts.push({ text: JSON.parse(init.body).text, resolve });
    });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ok = (text: string) => ({ ok: true, status: 200, blob: async () => ({ text }) });
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("frasi fisse", () => {
  it("ogni tappa del tour e ogni passo delle lezioni ha un codice; le risposte della chat no", () => {
    for (const t of [GREETING, ...TOUR.map((s) => s.text), ...LESSONS.flatMap((l) => [l.outro, ...l.steps.map((s) => s.text)])]) {
      const id = fixedVoiceId(plainText(t));
      expect(id).not.toBeNull();
      expect(fixedVoiceText(id!)).toBe(plainText(t));
    }
    expect(fixedVoiceId("Ecco il tuo groove: ho messo il kick in quattro.")).toBeNull();
    // nessun codice uguale per due frasi diverse
    const all = new Set([GREETING, ...TOUR.map((s) => s.text), ...LESSONS.flatMap((l) => [l.intro, l.outro, ...l.steps.map((s) => s.text)])].map(plainText));
    expect(fixedVoiceCount()).toBe(all.size);
  });
});

describe("voce del coach", () => {
  it("una tappa del tour suona subito dalla cache, senza chiedere la voce al server", async () => {
    const { speak } = await import("@/lib/voice-client");
    await speak(TOUR[1].text, "voce");
    expect(played).toHaveLength(1);
    expect(played[0]).toMatch(/^\/api\/voce\?f=[0-9a-z]+&v=voce&c=\d+$/);
    expect(posts).toHaveLength(0);
  });

  it("passo allo step dopo prima che arrivi la voce: suona solo la frase nuova", async () => {
    const { speak } = await import("@/lib/voice-client");
    const a = speak("Risposta uno", "voce");
    const b = speak("Risposta due", "voce");
    expect(aborted).toBe(1); // il download della prima frase si interrompe
    posts[1].resolve(ok("Risposta due"));
    await Promise.all([a, b]);
    await tick();
    expect(played).toEqual(["blob:Risposta due"]);
  });

  it("stop mentre la voce sta arrivando: non suona niente, nemmeno la voce del browser", async () => {
    const { speak, stopSpeaking } = await import("@/lib/voice-client");
    const a = speak("Ciao a te", "voce");
    stopSpeaking();
    await a;
    expect(played).toEqual([]);
    expect(browser).toEqual([]);
  });

  it("ElevenLabs che non risponde: silenzio, mai un'altra voce a metà", async () => {
    const { speak } = await import("@/lib/voice-client");
    const a = speak("Risposta", "voce");
    posts[0].resolve({ ok: false, status: 502 });
    await a;
    expect(played).toEqual([]);
    expect(browser).toEqual([]);
  });

  it("ElevenLabs non configurato (503): voce del browser, e da lì in poi sempre quella", async () => {
    const { speak } = await import("@/lib/voice-client");
    const a = speak("Prima", "voce");
    posts[0].resolve({ ok: false, status: 503 });
    await a;
    await speak(TOUR[1].text, "voce");
    expect(browser).toEqual(["Prima", plainText(TOUR[1].text)]);
    expect(played).toEqual([]);
  });

  it("se la frase fissa non parte dalla cache, la chiede al server e la suona", async () => {
    blockPlay = (src) => src.startsWith("/api/voce?f=");
    const { speak } = await import("@/lib/voice-client");
    const a = speak(TOUR[2].text, "voce");
    await tick();
    expect(posts.map((p) => p.text)).toEqual([plainText(TOUR[2].text)]);
    posts[0].resolve(ok("tappa"));
    await a;
    expect(played).toEqual(["blob:tappa"]);
  });
});

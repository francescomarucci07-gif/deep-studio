// L'ingresso audio per registrare: il microfono del computer o una scheda audio (Scarlett, Audient…). Il browser vede
// tutti gli ingressi del sistema; qui li elenco, apro quello scelto e prendo il canale giusto (sulle schede il microfono
// di solito è nell'ingresso 1 e la chitarra nel 2: mescolarli abbasserebbe la voce di 6 dB e aggiungerebbe il rumore
// dell'ingresso vuoto).

export type InputChannel = "1" | "2" | "mix";
export type InputDevice = { id: string; label: string };

export const INPUT_KEY = "ds-rec-ingresso";
export const CHANNEL_KEY = "ds-rec-canale";

// gli ingressi audio (i nomi ci sono solo dopo il permesso del microfono)
export async function listInputs(): Promise<InputDevice[]> {
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  const all = await navigator.mediaDevices.enumerateDevices();
  return all
    .filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications")
    .map((d, i) => ({ id: d.deviceId, label: d.label || `Ingresso ${i + 1}` }));
}

// Apre l'ingresso scelto, senza i filtri pensati per le videochiamate (cambiano il suono e il tempo). Se la scheda non
// c'è più (staccata) apre quello predefinito.
export async function openInput(deviceId?: string): Promise<MediaStream> {
  const audio: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: { ideal: 2 },
  };
  if (deviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({ audio: { ...audio, deviceId: { exact: deviceId } } });
    } catch (e) {
      if (!(e instanceof DOMException) || (e.name !== "OverconstrainedError" && e.name !== "NotFoundError")) throw e;
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio });
}

// quanti canali dà davvero l'ingresso (un microfono USB o quello del portatile spesso uno solo)
export function streamChannels(stream: MediaStream): number {
  const s = stream.getAudioTracks()[0]?.getSettings();
  return s?.channelCount ?? 2;
}

// Il nodo che porta il canale scelto (mono). Con un ingresso mono il canale 2 non esiste: uso l'1.
export function pickChannel(ctx: BaseAudioContext, src: AudioNode, channel: InputChannel, channels: number): AudioNode {
  if (channel === "mix" || channels < 2) {
    const g = ctx.createGain();
    g.channelCount = channels < 2 ? 1 : 2;
    g.channelCountMode = "explicit";
    g.channelInterpretation = "speakers";
    src.connect(g);
    return g;
  }
  const split = ctx.createChannelSplitter(2);
  src.connect(split);
  const g = ctx.createGain();
  g.channelCount = 1;
  g.channelCountMode = "explicit";
  split.connect(g, channel === "2" ? 1 : 0);
  return g;
}

// Il livello per la barra: il picco degli ultimi istanti, in dB (−60…0). Sopra −1 dB è "troppo forte".
export function peakDb(data: Float32Array): number {
  let peak = 0;
  for (const v of data) {
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }
  return peak > 0 ? Math.max(-60, 20 * Math.log10(peak)) : -60;
}
export const CLIP_DB = -1;
// da −60 dB (vuota) a 0 dB (piena)
export const meterFill = (db: number) => Math.max(0, Math.min(1, (db + 60) / 60));
export function levelWord(db: number): "basso" | "buono" | "forte" | "troppo" {
  if (db >= CLIP_DB) return "troppo";
  if (db >= -6) return "forte";
  if (db >= -30) return "buono";
  return "basso";
}

// Una registrazione dall'ingresso e dal canale scelti (I miei sample, Audio → MIDI): il canale passa da un piccolo
// grafo audio e il MediaRecorder registra la sua uscita mono; level() dà il picco per la barra mentre registri.
export async function recordInput(deviceId: string, channel: InputChannel) {
  const stream = await openInput(deviceId || undefined);
  const ctx = new AudioContext();
  await ctx.resume(); // un AudioContext nato dopo un await può partire sospeso: registrerebbe silenzio
  const pick = pickChannel(ctx, ctx.createMediaStreamSource(stream), channel, streamChannels(stream));
  const an = ctx.createAnalyser();
  an.fftSize = 2048;
  const dest = ctx.createMediaStreamDestination();
  dest.channelCount = 1;
  pick.connect(an);
  pick.connect(dest);
  const buf = new Float32Array(an.fftSize);
  const recorder = new MediaRecorder(dest.stream);
  return {
    recorder,
    level: () => {
      an.getFloatTimeDomainData(buf);
      return peakDb(buf);
    },
    close: () => {
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close();
    },
  };
}
export type InputRecording = Awaited<ReturnType<typeof recordInput>>;

// Registrare il microfono dentro l'orologio dello studio (tracce audio nella Song, passo 2). Un AudioWorklet riceve il
// microfono nello stesso AudioContext del sequencer e manda i campioni a pezzi, ognuno con l'istante (sul tempo
// dell'AudioContext) del suo primo campione. Così so esattamente quale campione corrisponde all'inizio della battuta:
// MediaRecorder non lo dice (parte "più o meno" quando lo chiami).

import { peakDb, pickChannel, streamChannels, type InputChannel } from "./audio-input";

const PROCESSOR = /* js */ `
class DsMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(4096);
    this.n = 0;
    this.t = 0;
    this.on = true;
    this.port.onmessage = (e) => { if (e.data === "stop") { this.flush(); this.on = false; } };
  }
  flush() {
    if (this.n) this.port.postMessage({ t: this.t, data: this.buf.slice(0, this.n) });
    this.n = 0;
  }
  process(inputs) {
    if (!this.on) return false;
    const x = inputs[0] && inputs[0][0];
    const len = x ? x.length : 128;
    if (this.n === 0) this.t = currentTime;
    if (this.n + len > this.buf.length) { this.flush(); this.t = currentTime; }
    if (x) this.buf.set(x, this.n); else this.buf.fill(0, this.n, this.n + len);
    this.n += len;
    return true;
  }
}
registerProcessor("ds-mic", DsMic);
`;

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();
function loadMic(ctx: AudioContext) {
  let p = loaded.get(ctx);
  if (!p) {
    const url = URL.createObjectURL(new Blob([PROCESSOR], { type: "application/javascript" }));
    p = ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url));
    loaded.set(ctx, p);
  }
  return p;
}

export class MicRecorder {
  private chunks: { t: number; data: Float32Array }[] = [];
  private meterBuf = new Float32Array(2048);
  private constructor(
    private ctx: AudioContext,
    private stream: MediaStream,
    private src: MediaStreamAudioSourceNode,
    private pick: AudioNode,
    private node: AudioWorkletNode,
    private mute: GainNode,
    private meter: AnalyserNode,
  ) {
    node.port.onmessage = (e: MessageEvent<{ t: number; data: Float32Array }>) => this.chunks.push(e.data);
  }

  static async open(ctx: AudioContext, stream: MediaStream, channel: InputChannel = "1") {
    await loadMic(ctx);
    const src = ctx.createMediaStreamSource(stream);
    // solo il canale scelto della scheda audio (o tutti e due mescolati)
    const pick = pickChannel(ctx, src, channel, streamChannels(stream));
    const node = new AudioWorkletNode(ctx, "ds-mic", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit" });
    // il microfono NON va alle casse (in cuffia sentiresti l'eco, con le casse fischierebbe): esce a volume zero, ma
    // collegato, perché il browser fa lavorare solo i nodi che arrivano all'uscita
    const mute = ctx.createGain();
    mute.gain.value = 0;
    pick.connect(node).connect(mute).connect(ctx.destination);
    const meter = ctx.createAnalyser();
    meter.fftSize = 2048;
    pick.connect(meter);
    return new MicRecorder(ctx, stream, src, pick, node, mute, meter);
  }

  // il picco di adesso in dB, per la barra del livello
  level() {
    this.meter.getFloatTimeDomainData(this.meterBuf);
    return peakDb(this.meterBuf);
  }

  // il ritardo dell'ingresso (microfono → browser), se il browser lo dice
  get inputLatency() {
    const s = this.stream.getAudioTracks()[0]?.getSettings() as MediaTrackSettings & { latency?: number };
    return typeof s?.latency === "number" && s.latency > 0 && s.latency < 0.5 ? s.latency : 0;
  }

  // Ferma tutto e restituisce l'audio a partire dall'istante "from" (tempo dell'AudioContext). Prima dei campioni arrivati
  // mette silenzio.
  async stop(from: number): Promise<{ data: Float32Array; sampleRate: number }> {
    this.node.port.postMessage("stop");
    await new Promise((ok) => setTimeout(ok, 120)); // l'ultimo pezzo arriva dal thread audio
    this.src.disconnect();
    this.pick.disconnect();
    this.node.disconnect();
    this.mute.disconnect();
    this.stream.getTracks().forEach((t) => t.stop());
    return { data: takeFrom(this.chunks, from, this.ctx.sampleRate), sampleRate: this.ctx.sampleRate };
  }

  cancel() {
    this.node.port.postMessage("stop");
    this.src.disconnect();
    this.pick.disconnect();
    this.node.disconnect();
    this.mute.disconnect();
    this.stream.getTracks().forEach((t) => t.stop());
  }
}

// I pezzi del worklet uniti in un solo array, dall'istante "from" in poi (separata per i test)
export function takeFrom(chunks: { t: number; data: Float32Array }[], from: number, rate: number): Float32Array {
  if (!chunks.length) return new Float32Array(0);
  const t0 = chunks[0].t;
  const total = chunks.reduce((a, c) => Math.max(a, Math.round((c.t - t0) * rate) + c.data.length), 0);
  const all = new Float32Array(total);
  for (const c of chunks) all.set(c.data, Math.round((c.t - t0) * rate));
  const skip = Math.round((from - t0) * rate);
  if (skip >= 0) return all.slice(Math.min(skip, all.length));
  const out = new Float32Array(all.length - skip); // "from" è prima del primo campione: silenzio davanti
  out.set(all, -skip);
  return out;
}

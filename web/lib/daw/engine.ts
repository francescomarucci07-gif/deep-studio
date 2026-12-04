// Il motore in tempo reale dello studio: Web Audio API del browser, niente librerie.
// Come un sequencer hardware: un orologio guarda 100 ms avanti e programma i colpi con precisione
// sul tempo dell'AudioContext (setInterval da solo "balla", il clock audio no).
// I suoni stanno in graph.ts, condivisi con l'export WAV.
import { Graph } from "./graph";
import { loadLimiter } from "./limiter";
import { MicRecorder } from "./mic-recorder";
import type { InputChannel } from "./audio-input";
import { STEPS, barOf, patBars, songLength, type ChannelId, type Chord, type Clip, type Project, type Slot } from "./project";

// quanto avanti programma l'orologio: più margine = regge meglio i momenti in cui il browser è occupato
// (apertura del progetto, ridisegno della pagina), ma il Play e i cambi arrivano un attimo dopo
const LOOKAHEAD_S = 0.15;
// Se il browser resta bloccato più del margine, gli step il cui momento è già passato da più di LATE_S non si suonano:
// meglio perdere un colpo che sentire tutti i colpi rimasti indietro ammucchiati, fuori tempo (come i sequencer veri).
const LATE_S = 0.03;
const TICK_MS = 25;

// Cosa suona: in modalità pattern il pattern che stai modificando, in modalità song la canzone
export type Playback = { song: boolean; editing: Slot };

export class Engine {
  private ctx: AudioContext;
  private graph: Graph;
  private timer: ReturnType<typeof setInterval> | null = null;
  private midBar = false; // partito a metà battuta: le automazioni di questa battuta vanno messe subito
  private fresh = false; // il primo step dopo il Play o dopo il ritorno al marker: le clip audio già iniziate ripartono da lì
  private run = 0; // cambia a ogni Stop: gli avvisi dei passi programmati prima dello Stop non arrivano più
  private step = 0;
  private bar = 0;
  private nextTime = 0;
  private loopFrom = 0;
  private loop = 0; // in modalità pattern: quante battute sono passate (per i pattern lunghi)
  // gli ultimi step programmati, con il loro orario: servono a registrare sullo step più vicino
  private recent: { t: number; step: number; slot: Slot | null }[] = [];
  // count-in: i click programmati e i timer del conto, da fermare se premi Stop durante il conto
  private clicks: OscillatorNode[] = [];
  private countTimers: ReturnType<typeof setTimeout>[] = [];
  // durante il count-in lo studio riceve 4, 3, 2, 1 e poi 0 quando parte la battuta
  onCount?: (n: number) => void;
  // metronomo: un click su ogni battito mentre suona (più acuto sull'1); come il count-in, non entra nell'export
  metronome = false;

  constructor(
    private getProject: () => Project,
    private getPlayback: () => Playback,
    private onStep: (step: number, bar: number, slot: Slot | null) => void,
  ) {
    // iPhone: senza questo, con l'interruttore del silenzioso l'audio del web non si sente (è musica, non un suono di
    // sistema). Safari 16.4+; gli altri browser non hanno audioSession e lo ignorano.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    this.ctx = new AudioContext();
    this.graph = new Graph(this.ctx, getProject);
    // il limiter vero si carica in sottofondo; play e anteprime lo aspettano (pochi millisecondi)
    this.ready = loadLimiter(this.ctx).then((ok) => {
      if (ok) this.graph.useRealLimiter();
    });
  }

  private ready: Promise<void>;
  // l'istante (tempo dell'AudioContext) in cui suona il primo step dopo il Play, count-in escluso
  startedAt = 0;
  // mentre registri l'audio nella Song: la canzone va avanti fino a questa battuta invece di tornare al marker alla fine
  extendTo = 0;

  // il microfono nello stesso orologio del sequencer (registrare nella Song, mic-recorder.ts)
  async openMic(stream: MediaStream, channel: InputChannel = "1") {
    await this.ctx.resume();
    return MicRecorder.open(this.ctx, stream, channel);
  }
  // il ritardo dell'uscita (browser → casse o cuffie)
  get outputDelay() {
    return (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0);
  }

  // quanto sta abbassando il limiter del master (dB, 0 = niente): per la spia nel mixer
  get limiterDb() {
    return this.graph.limiterDb;
  }

  // le misure del mix adesso, per il parere in tempo reale (listen.ts)
  listenFrame() {
    return this.graph.listenFrame();
  }

  get playing() {
    return this.timer !== null;
  }

  // fromBar: in modalità song la battuta da cui partire (il marker); a fine canzone si torna lì.
  // countIn: quanti click di metronomo (uno per battito) prima della prima battuta; 0 = parte subito.
  // fromStep: lo step (0–15) della battuta da cui partire, per partire a metà battuta (il cursore del lettore dei link).
  async start(fromBar = 0, countIn = 0, fromStep = 0) {
    // prima sblocco l'audio, poi aspetto il limiter: su iPhone e Safari l'audio parte solo se resume() arriva nello
    // stesso istante del tocco (prima di qualsiasi await), altrimenti resta muto
    const unlocked = this.ctx.resume();
    await this.ready;
    await unlocked;
    this.step = Math.max(0, Math.min(STEPS - 1, Math.floor(fromStep)));
    this.midBar = this.step > 0;
    this.fresh = true;
    this.recent = [];
    this.bar = fromBar;
    this.loopFrom = fromBar;
    this.loop = 0;
    const t0 = this.ctx.currentTime + 0.05;
    const beat = 60 / this.getProject().bpm;
    for (let i = 0; i < countIn; i++) {
      const t = t0 + i * beat;
      this.clicks.push(this.graph.click(t, i === 0));
      this.later(t, countIn - i);
    }
    this.nextTime = t0 + countIn * beat;
    this.startedAt = this.nextTime;
    if (countIn > 0) this.later(this.nextTime, 0);
    // l'orologio parte subito: programma la prima battuta solo quando il conto sta per finire
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  // avvisa lo studio del numero del conto quando quel click arriva alle casse
  private later(t: number, n: number) {
    const ms = Math.max(0, (t - this.ctx.currentTime) * 1000);
    this.countTimers.push(setTimeout(() => this.onCount?.(n), ms));
  }

  // Dove scrivere una nota suonata adesso (quantizzazione come in FL): lo step il cui suono arriva alle
  // casse più vicino a questo istante. Conto la latenza dell'uscita audio: suoni su quello che senti.
  // pressedAt: l'istante in cui il tasto è stato premuto (event.timeStamp), non quello in cui il programma
  // se ne accorge: se lo studio sta ridisegnando, l'evento arriva qualche decina di ms dopo.
  recordPosition(pressedAt?: number): { step: number; slot: Slot | null } | null {
    if (!this.playing || this.recent.length === 0) return null;
    const ctx = this.ctx;
    let heard = ctx.currentTime - (ctx.outputLatency || 0) - (ctx.baseLatency || 0);
    // getOutputTimestamp: quale istante dell'audio esce dalle casse in quel momento (latenza compresa)
    const out = typeof ctx.getOutputTimestamp === "function" ? ctx.getOutputTimestamp() : null;
    if (pressedAt !== undefined && out?.contextTime && out.performanceTime) {
      heard = out.contextTime + (pressedAt - out.performanceTime) / 1000;
    }
    let best = this.recent[0];
    for (const r of this.recent) if (Math.abs(r.t - heard) < Math.abs(best.t - heard)) best = r;
    return { step: best.step, slot: best.slot };
  }

  stop() {
    this.run++;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.graph.stopClips();
    for (const c of this.clicks) {
      try {
        c.stop();
      } catch {
        // già finito
      }
    }
    this.clicks = [];
    this.countTimers.forEach(clearTimeout);
    this.countTimers = [];
    this.onCount?.(0);
    this.onStep(-1, -1, null);
  }

  close() {
    this.stop();
    void this.ctx.close();
  }

  applyMixer() {
    this.graph.applyMixer();
  }

  // i canali da ascoltare da soli (vuoto = tutti)
  setSolo(ids: Iterable<ChannelId>) {
    this.graph.setSolo(ids);
  }

  // senza slot suona con il suono del pattern che stai modificando
  async preview(id: ChannelId, opts: { note?: number; chord?: Chord; slot?: Slot; level?: number } = {}) {
    // prima sblocco l'audio, poi aspetto il limiter: su iPhone e Safari l'audio parte solo se resume() arriva nello
    // stesso istante del tocco (prima di qualsiasi await), altrimenti resta muto
    const unlocked = this.ctx.resume();
    await this.ready;
    await unlocked;
    this.graph.preview(id, this.ctx.currentTime + 0.01, { ...opts, slot: opts.slot ?? this.getPlayback().editing });
  }

  // una clip audio da sola, dall'inizio (Stop la ferma)
  async previewClip(c: Clip) {
    const unlocked = this.ctx.resume();
    await this.ready;
    await unlocked;
    this.graph.stopClips();
    this.graph.clip(c, this.ctx.currentTime + 0.02);
  }
  stopPreview() {
    this.graph.stopClips();
  }

  private tick() {
    const p = this.getProject();
    const { song, editing } = this.getPlayback();
    const stepDur = 60 / p.bpm / 4;
    this.graph.setAutomating(song);
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD_S) {
      const late = this.nextTime < this.ctx.currentTime - LATE_S;
      const s = this.step;
      const len = Math.max(songLength(p), song ? this.extendTo : 0);
      const back = this.loopFrom < len ? this.loopFrom : 0; // il marker, se è dentro la canzone
      const bar = song ? (this.bar < len ? this.bar : back) : 0;
      const slot = song ? p.song[bar] : editing;
      // la battuta del pattern che suona adesso (pattern lunghi): in song dalle caselle di fila, in pattern dal giro
      const k = slot ? (song ? barOf(p, p.song, bar) : this.loop % patBars(p.patterns[slot])) : 0;
      const ps = k * STEPS + s; // lo step contato dall'inizio del pattern
      if (this.metronome && s % 4 === 0 && !late) this.graph.click(this.nextTime, s === 0);
      // swing: gli step in levare (2, 4, 6… contando da 1) arrivano un po' dopo
      const t = this.nextTime + (s % 2 === 1 ? p.swing * stepDur : 0);
      if (song && (s === 0 || this.midBar)) this.graph.automateBar(bar, this.nextTime - s * stepDur, STEPS * stepDur, songLength(p) - 1);
      this.midBar = false;
      if (song && (s === 0 || this.fresh) && !late) this.graph.clipsAt(bar, s, this.nextTime, this.fresh);
      if (!late) this.fresh = false;
      if (slot && !late) this.graph.playStep(p.patterns[slot], ps, t, stepDur);
      this.recent.push({ t, step: ps, slot });
      if (this.recent.length > 32) this.recent.shift();
      const delay = Math.max(0, (t - this.ctx.currentTime) * 1000);
      const run = this.run;
      setTimeout(() => this.timer && run === this.run && this.onStep(ps, bar, slot), delay);
      this.nextTime += stepDur;
      this.step = (s + 1) % STEPS;
      if (this.step === 0) {
        if (bar + 1 >= len) this.fresh = true; // si torna al marker: una clip che lo attraversa riparte da lì
        this.bar = bar + 1 < len ? bar + 1 : back;
        this.loop++;
      }
    }
  }
}

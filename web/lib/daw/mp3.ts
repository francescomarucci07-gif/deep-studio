// MP3 (ADR-0003): le registrazioni del piano gratuito si salvano in MP3 128 kbps (circa 5 volte meno di un WAV), e l'export
// offre anche il mix in MP3. L'encoder è LAME in JavaScript (@breezystack/lamejs, LGPL-3.0, file a parte non modificato):
// si scarica solo quando serve.
//
// Il "silenzio nascosto": ogni MP3 comincia con qualche centinaio di campioni in più (il ritardo di encoder e decoder;
// con Chrome 1105 campioni, 25 ms). Su un colpo di batteria si sentirebbe in ritardo sul beat. Siccome il ritardo dipende
// dal browser, ognuno lo misura da solo una volta: decodifica CAL (un click codificato con lo stesso encoder, 835 byte) e
// cerca dove è finito il click. Poi trimMp3 toglie quei campioni dall'inizio di ogni nostro MP3.

export const MP3_KBPS = 128; // le registrazioni
export const MP3_EXPORT_KBPS = 320; // il mix esportato

// pezzi da 1152 campioni (un frame MP3); ogni tanto lascio respirare il browser, una canzone lunga ci mette qualche secondo
export async function encodeMp3(channels: Float32Array[], rate: number, kbps = MP3_KBPS, onProgress?: (p: number) => void): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const enc = new Mp3Encoder(channels.length, rate, kbps);
  const n = channels[0].length;
  const toInt = (a: Float32Array, from: number, to: number) => {
    const out = new Int16Array(to - from);
    for (let i = from; i < to; i++) {
      const v = Math.max(-1, Math.min(1, a[i]));
      out[i - from] = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
    }
    return out;
  };
  const parts: BlobPart[] = [];
  const STEP = 1152 * 40;
  for (let i = 0; i < n; i += STEP) {
    const end = Math.min(n, i + STEP);
    const l = toInt(channels[0], i, end);
    const r = channels[1] ? toInt(channels[1], i, end) : undefined;
    for (let k = 0; k < l.length; k += 1152) {
      const out = enc.encodeBuffer(l.subarray(k, k + 1152), r?.subarray(k, k + 1152));
      if (out.length) parts.push(new Uint8Array(out));
    }
    onProgress?.(end / n);
    await new Promise((ok) => setTimeout(ok, 0));
  }
  const last = enc.flush();
  if (last.length) parts.push(new Uint8Array(last));
  return new Blob(parts, { type: "audio/mpeg" });
}

const CAL = "//uQxAAAF6jvQDT9AAsyIm83OXZCDgTcTcTcTcTcTcesnZcycEEFsE0EME0HoJwdDO1h0x0V0V1dwEiYgAAoExpk0rE3cM4sU4Lk16UzI0IBtpKGsLCLEYg1yHLGdeVxuNxunz/P8KlJhh+eGH7z7+GFPbz//zzp6SxhhhhhhSU9PnnnnnXp6SkwwwwwqWKenzzzzzr26SkAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAAw8PDw8AAAAAA5RIJBgOBwOBeGAgCAADJ6aNRqrHn+bPhxlxc61/mym6cStesf8DBvQ0IDD1RLzwMxJQLAMlqsCQNWsh7If0CQADXAzwEyIAwzwXDAxaYUJAxNAUtNP4GDThgAGGKhdgGF2hnQGCIA/4GENBBf/gYFQBegYBiA4AYD2A8AYD2BFAYBAApgYC4Atop0nf8DADgBMBcACAwAcAGAwAcAIBvKBgAAACBgAAAH//ikg1cGrhjRQIhUdQoIVt//+YkVIqZF4vGJdLqRe/+FQVLPTEE//uSxAAD1wjy3h2NgAAAADSAAAAEdJQJMZl0+7Luw7OxF/Y4j0WWRyWSYDmiJhYgChoKDZnSqbI0msG4iODfa48PANiKTH1g29qNZPBIyMAETFAtNQwEKAwChJMACTEBcxgZMSC1EAKFGIiRflCcYGBFolrTbDV2sRo31cmdlT/X31ZzPRFyX9lupVGo1ytTdq0vJVGrNaNS61vGls9xx/LLdLS9q0tnn5ZZfr944/WpuZU2T24iPAqBQV8SnQaUHfTBW4t8GlHs8oGniVMQU1FAwAJCAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
// il click di CAL, come è stato codificato
const CLICK = Array.from({ length: 400 }, (_, i) => Math.sin(i / 3) * (1 - i / 400));

let offset: Promise<number> | null = null;
// quanti campioni (a 44,1 kHz) il decoder di questo browser mette prima del suono vero
export function mp3Offset(): Promise<number> {
  offset ??= (async () => {
    const bytes = Uint8Array.from(atob(CAL), (c) => c.charCodeAt(0));
    const d = (await new OfflineAudioContext(1, 1, 44100).decodeAudioData(bytes.buffer)).getChannelData(0);
    let best = 0;
    let lag = 0;
    for (let k = 0; k + CLICK.length <= d.length && k < 4000; k++) {
      let s = 0;
      for (let i = 0; i < CLICK.length; i++) s += d[k + i] * CLICK[i];
      if (s > best) {
        best = s;
        lag = k;
      }
    }
    return lag;
  })().catch(() => 0);
  return offset;
}

// un nostro MP3 già decodificato, senza il silenzio nascosto all'inizio
export async function trimMp3(buf: AudioBuffer): Promise<AudioBuffer> {
  const skip = Math.round(((await mp3Offset()) * buf.sampleRate) / 44100);
  if (skip <= 0 || skip >= buf.length) return buf;
  const out = new AudioBuffer({ length: buf.length - skip, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(skip) as Float32Array<ArrayBuffer>, c);
  return out;
}

export const isMp3 = (path: string) => path.endsWith(".mp3");

import { describe, expect, it } from "vitest";
import { measureVoice } from "@/lib/daw/measure";

const SR = 44100;
const tone = (hz: number, amp: number, sec = 3) => {
  const x = new Float32Array(SR * sec);
  for (let i = 0; i < x.length; i++) x[i] = amp * Math.sin((2 * Math.PI * hz * i) / SR);
  return [x, x.slice()];
};

describe("measureVoice", () => {
  it("dice di quanto la voce sta sopra o sotto il beat", () => {
    const m = measureVoice(tone(1000, 0.2), tone(1000, 0.1), SR);
    expect(m?.voce_vs_beat_db).toBeCloseTo(6, 0); // il doppio dell'ampiezza = +6 dB
  });

  it("vede il rimbombo sotto i 150 Hz e le s tra 5 e 10 kHz", () => {
    const beat = tone(1000, 0.1);
    const cupa = measureVoice(tone(100, 0.2), beat, SR)!;
    const pulita = measureVoice(tone(1000, 0.2), beat, SR)!;
    const sibilante = measureVoice(tone(7000, 0.2), beat, SR)!;
    expect(cupa.voce_low_db).toBeGreaterThan(-3);
    expect(pulita.voce_low_db).toBeLessThan(-30);
    expect(sibilante.voce_sibilanti_db).toBeGreaterThan(-3);
    expect(pulita.voce_sibilanti_db).toBeLessThan(-30);
  });

  it("niente misure se la voce è muta o il tratto è troppo corto", () => {
    expect(measureVoice(tone(1000, 0), tone(1000, 0.1), SR)).toBeNull();
    expect(measureVoice(tone(1000, 0.2), tone(1000, 0.1), SR, 0, SR * 0.2)).toBeNull();
  });
});

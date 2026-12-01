// Audio → MIDI: dalle note "sentite" da Basic Pitch alle note del Roll (la rete neurale qui non serve).
import { describe, expect, it } from "vitest";
import { toRollNotes, type HeardNote } from "@/lib/daw/audio-midi";

// a 120 BPM uno step (1/16) dura 0,125 s
const h = (start: number, dur: number, pitch: number, amp = 0.6): HeardNote => ({ start, dur, pitch, amp });

describe("toRollNotes", () => {
  it("quantizza ai sedicesimi, la prima nota sul primo step, lunghezza e velocity dalla forza", () => {
    const out = toRollNotes([h(0.3, 0.25, 72, 1), h(0.55, 0.12, 74, 0)], 120, "lead", 16);
    expect(out).toEqual([
      { s: 0, n: 72, len: 2, vel: 1 },
      { s: 2, n: 74, len: 1, vel: 0.3 },
    ]);
    // senza allineare, la prima nota resta dov'era (0,3 s ≈ step 2)
    expect(toRollNotes([h(0.3, 0.25, 72)], 120, "lead", 16, false)[0].s).toBe(2);
  });

  it("porta le note nell'estensione dello strumento (una voce che canta Do4 nel basso diventa un Do grave)", () => {
    const [b] = toRollNotes([h(0, 0.5, 60)], 120, "bass", 16);
    expect(b.n % 12).toBe(0);
    expect(b.n).toBeLessThan(48);
  });

  it("basso mono: sullo stesso step vince la nota più forte; il lead tiene più note insieme", () => {
    const due = [h(0, 0.2, 40, 0.3), h(0.01, 0.2, 43, 0.9)];
    expect(toRollNotes(due, 120, "bass", 16).map((x) => x.n)).toEqual([43]);
    expect(toRollNotes([h(0, 0.2, 72), h(0.01, 0.2, 76)], 120, "lead", 16).map((x) => x.n)).toEqual([72, 76]);
  });

  it("le note oltre la fine del pattern restano fuori", () => {
    const out = toRollNotes([h(0, 0.1, 72), h(2.5, 0.1, 74)], 120, "lead", 16); // 2,5 s = step 20, il pattern ne ha 16
    expect(out.map((x) => x.s)).toEqual([0]);
    expect(toRollNotes([h(0, 0.1, 72), h(2.5, 0.1, 74)], 120, "lead", 32).map((x) => x.s)).toEqual([0, 20]);
  });
});

import { describe, expect, it } from "vitest";
import { nomeFile } from "@/lib/esporta-dati";

describe("nomeFile", () => {
  it("toglie i caratteri che Windows non accetta e i doppioni (anche maiuscole/minuscole)", () => {
    const usati = new Set<string>();
    expect(nomeFile('Groove: "A/B"?', usati)).toBe("Groove A B");
    expect(nomeFile("groove a b", usati)).toBe("groove a b (2)");
    expect(nomeFile("", usati, ".mp3")).toBe("senza nome.mp3");
    expect(nomeFile("", usati, ".mp3")).toBe("senza nome (2).mp3");
    expect(nomeFile("...nascosto", usati)).toBe("nascosto");
    expect(nomeFile("x".repeat(100), usati)).toHaveLength(60);
  });
});

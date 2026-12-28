import { describe, expect, it } from "vitest";
import { parseRipresa } from "@/lib/daw/ripresa";
import { LESSONS } from "@/lib/daw/lessons";

describe("parseRipresa", () => {
  it("tiene solo quello che ha senso oggi", () => {
    expect(parseRipresa(null)).toEqual({});
    expect(parseRipresa("non json")).toEqual({});
    expect(parseRipresa('{"pat":"B","vista":"mixer","lezione":{"id":"groove","step":2}}')).toEqual({ pat: "B", vista: "mixer", lezione: { id: "groove", step: 2 } });
    expect(parseRipresa('{"pat":"Z","lezione":{"id":"sparita","step":2}}')).toEqual({});
    // al primo passo non c'è niente da riprendere; un passo oltre la fine = l'ultimo
    expect(parseRipresa('{"lezione":{"id":"groove","step":0}}')).toEqual({});
    const n = LESSONS.find((l) => l.id === "groove")!.steps.length;
    expect(parseRipresa('{"lezione":{"id":"groove","step":99}}').lezione).toEqual({ id: "groove", step: n - 1 });
  });
});

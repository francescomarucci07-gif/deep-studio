// "Riprendi da dove eri": per ogni progetto il browser si ricorda il pattern aperto, la vista e la lezione a metà
// (localStorage, chiave per progetto). Niente sul server: su un altro computer lo studio riparte da A e Beat.
import { SLOTS, type Slot } from "./project";
import { LESSONS } from "./lessons";

export type Ripresa = { pat?: Slot; vista?: string; lezione?: { id: string; step: number } };

const key = (projectId: string) => `ds-ripresa:${projectId}`;

// legge un valore salvato da un'altra versione dello studio senza fidarsi: tiene solo quello che ha senso oggi
export function parseRipresa(raw: string | null): Ripresa {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "null");
  } catch {
    return {};
  }
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>;
  const out: Ripresa = {};
  if (SLOTS.includes(o.pat as Slot)) out.pat = o.pat as Slot;
  if (typeof o.vista === "string") out.vista = o.vista;
  const l = o.lezione as Record<string, unknown> | undefined;
  const lesson = l && LESSONS.find((x) => x.id === l.id);
  // un passo che non c'è più (lezione accorciata) = si riprende dall'ultimo
  if (lesson && Number.isInteger(l.step) && (l.step as number) > 0)
    out.lezione = { id: lesson.id, step: Math.min(l.step as number, lesson.steps.length - 1) };
  return out;
}

export function readRipresa(projectId: string): Ripresa {
  try {
    return parseRipresa(localStorage.getItem(key(projectId)));
  } catch {
    return {};
  }
}

// cambia solo i campi passati; `lezione: undefined` la toglie
export function writeRipresa(projectId: string, patch: Partial<Ripresa>) {
  try {
    const next = { ...readRipresa(projectId), ...patch };
    if (!next.lezione) delete next.lezione;
    localStorage.setItem(key(projectId), JSON.stringify(next));
  } catch {
    // storage non disponibile: si riparte da capo, come prima
  }
}

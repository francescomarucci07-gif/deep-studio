"use client";

// La pagina Auto: le automazioni del filtro, del volume, dei send e delle manopole dei plugin, battuta per battuta.
import {
  AUTO_TARGETS,
  type AutoTarget,
  CHANNEL_IDS,
  type ChannelId,
  MIX_TARGETS,
  type MixTarget,
  SEND_KINDS,
  type SendKind,
  isBus,
  laneValue,
  sendKey,
} from "@/lib/daw/project";
import { useRef, useState } from "react";
import { channelName, channelUsed } from "./ui";
import type { Studio } from "./useStudio";

export function AutoView({ studio }: { studio: Studio }) {
  const {
    autoBase,
    autoLabel,
    autoMin,
    autoParam,
    autoScroll,
    autoTarget,
    bar,
    clearLane,
    isVol,
    isSend,
    lane,
    playing,
    project,
    setAutoParam,
    setAutoTarget,
    setPoint,
    setPoints,
    setVolTarget,
    songMode,
    volTarget,
    sendCh,
    setSendCh,
    sendKind,
    setSendKind,
    isPlug,
    plugTarget,
    plugTargets,
    setPlugTarget,
    plugOpts,
    plugLaneKey,
    setPlugPick,
  } = studio;
  const full = isVol || isSend || isPlug; // corsie da 0 a 1 (il filtro va da -1 a 1)
  // Matita e Gomma (come le automation clip di FL): premi e trascini sopra le battute
  const [tool, setTool] = useState<"" | "pen" | "erase">("");
  const grid = useRef<HTMLDivElement>(null);
  const last = useRef<{ b: number; v: number } | null>(null);
  // dal puntatore alla battuta (la colonna sotto) e al valore (l'altezza sul cursore di quella colonna)
  const pointAt = (x: number, y: number) => {
    const bars = [...(grid.current?.querySelectorAll<HTMLElement>(".hw-auto-bar") ?? [])];
    if (!bars.length) return null;
    let b = bars.findIndex((el) => x < el.getBoundingClientRect().right + 2.5); // metà dello spazio tra due colonne
    if (b < 0) b = bars.length - 1;
    const f = (bars[b].querySelector(".hw-auto-fader") ?? bars[b]).getBoundingClientRect();
    const u = Math.max(0, Math.min(1, 1 - (y - f.top) / f.height));
    const step = full ? 0.01 : 0.02;
    let v = Math.round((autoMin + u * (1 - autoMin)) / step) * step;
    if (!full && Math.abs(v) < 0.05) v = 0; // il filtro si aggancia al centro (spento): così un build si riapre davvero
    return { b, v: Math.round(v * 100) / 100 };
  };
  const draw = (x: number, y: number, gesture: "start" | "move") => {
    const at = pointAt(x, y);
    if (!at) return;
    const from = gesture === "move" && last.current ? last.current : at;
    // le battute saltate muovendo veloce: in linea retta dall'ultimo punto
    const pts: [number, number | null][] = [];
    const dir = at.b >= from.b ? 1 : -1;
    for (let b = from.b; b !== at.b + dir; b += dir) {
      const k = at.b === from.b ? 1 : (b - from.b) / (at.b - from.b);
      pts.push([b, tool === "erase" ? null : Math.round((from.v + (at.v - from.v) * k) * 100) / 100]);
    }
    setPoints(pts, gesture);
    last.current = at;
  };

  // Selezione di battute (sui numeri) e copia/incolla, come nella playlist di FL. Gli appunti tengono la forma in 0–1 (dal
  // basso all'alto della corsia), così un build del filtro si incolla anche sul volume o su un send.
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  const [clip, setClip] = useState<(number | null)[] | null>(null);
  const selecting = useRef(false);
  const lo = sel ? Math.min(sel.a, sel.b) : -1;
  const hi = sel ? Math.max(sel.a, sel.b) : -1;
  const toU = (v: number) => (v - autoMin) / (1 - autoMin);
  const fromU = (u: number) => Math.round((autoMin + u * (1 - autoMin)) * 100) / 100;
  const copy = () => {
    if (!sel) return;
    setClip(Array.from({ length: hi - lo + 1 }, (_, i) => (lane?.[lo + i] ?? null) === null ? null : toU(lane![lo + i]!)));
  };
  const pasteAt = (at: number, what = clip) => {
    if (!what || at >= project.song.length) return;
    setPoints(what.map((u, i) => [at + i, u === null ? null : fromU(u)]), "start");
    setSel({ a: at, b: Math.min(project.song.length - 1, at + what.length - 1) });
  };
  const duplicate = () => {
    if (!sel) return;
    const what = Array.from({ length: hi - lo + 1 }, (_, i) => (lane?.[lo + i] ?? null) === null ? null : toU(lane![lo + i]!));
    setClip(what);
    pasteAt(hi + 1, what);
  };
  const erase = () => sel && setPoints(Array.from({ length: hi - lo + 1 }, (_, i) => [lo + i, null]), "start");
  const onKey = (e: React.KeyboardEvent) => {
    if (!sel) return;
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && k === "c") copy();
    else if (ctrl && k === "v") pasteAt(lo);
    else if (ctrl && k === "d") duplicate();
    else if (!ctrl && (e.key === "Delete" || e.key === "Backspace")) erase();
    else if (!ctrl && e.key === "Escape") setSel(null);
    else return;
    e.preventDefault();
    e.stopPropagation(); // non arriva alla tastiera dello studio (pad, scorciatoie del browser)
  };
  const what = isPlug ? "plugin" : isSend ? "send" : isVol ? "volume" : "filtro";
  const targetName = (t: MixTarget) => (t === "master" ? "Master" : isBus(t) ? `Bus ${project.buses[t].name}` : channelName(project, t));
  const hasPlugLane = (t: MixTarget) => Object.keys(project.plugAuto ?? {}).some((k) => k.startsWith(`${t}:`));
  const kindName = (k: SendKind) => (k === "rev" ? "Riverbero" : k === "dly" ? "Delay" : `→ Bus ${project.buses[k].name}`);
  // i send dei bus: solo quelli dei bus nel mixer (o con una corsia già scritta)
  const kinds = SEND_KINDS.filter((k) => !isBus(k) || project.buses[k].shown || project.sendAuto?.[sendKey(sendCh, k)]);
  const hasSendLane = (c: ChannelId) => SEND_KINDS.some((k) => project.sendAuto?.[sendKey(c, k)]);
  return (
    <section className="hw-panel hw-auto" data-panel="auto" aria-label="Automazione" onKeyDown={onKey}>
      <div className="hw-seq-head">
        <h2 className="hw-title">Automazione · {what}</h2>
        <div className="hw-patterns">
          <div className="hw-seg" role="group" aria-label="Cosa automatizzare">
            {(["filter", "volume", "send", "plugin"] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="hw-btn hw-btn--small"
                aria-pressed={autoParam === k}
                onClick={() => setAutoParam(k)}
              >
                <span className="hw-btn-led" />
                {k === "filter" ? "Filtro" : k === "volume" ? "Volume" : k === "send" ? "Send" : "Plugin"}
              </button>
            ))}
          </div>
          <label className="hw-visually-hidden" htmlFor="auto-target">
            Di quale canale
          </label>
          {isPlug ? (
            plugTarget ? (
              <>
                <select id="auto-target" className="hw-select" value={plugTarget} onChange={(e) => setPlugTarget(e.target.value as MixTarget)}>
                  {plugTargets.map((t) => (
                    <option key={t} value={t}>
                      {hasPlugLane(t) ? "● " : ""}
                      {targetName(t)}
                    </option>
                  ))}
                </select>
                <label className="hw-visually-hidden" htmlFor="auto-plug">
                  Quale manopola
                </label>
                <select id="auto-plug" className="hw-select" value={plugLaneKey} onChange={(e) => setPlugPick(e.target.value)}>
                  {plugOpts.map((o) => (
                    <option key={o.key} value={o.key}>
                      {project.plugAuto?.[o.key] ? "● " : ""}
                      {o.label}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <span className="hw-hint">Nessun plugin negli insert: mettine uno dal Mixer (FX).</span>
            )
          ) : isSend ? (
            <>
              <select id="auto-target" className="hw-select" value={sendCh} onChange={(e) => setSendCh(e.target.value as ChannelId)}>
                {CHANNEL_IDS.filter((c) => channelUsed(project, c) || hasSendLane(c) || c === sendCh).map((c) => (
                  <option key={c} value={c}>
                    {hasSendLane(c) ? "● " : ""}
                    {channelName(project, c)}
                  </option>
                ))}
              </select>
              <label className="hw-visually-hidden" htmlFor="auto-send">
                Quale send
              </label>
              <select id="auto-send" className="hw-select" value={sendKind} onChange={(e) => setSendKind(e.target.value as SendKind)}>
                {kinds.map((k) => (
                  <option key={k} value={k}>
                    {project.sendAuto?.[sendKey(sendCh, k)] ? "● " : ""}
                    {kindName(k)}
                  </option>
                ))}
              </select>
            </>
          ) : isVol ? (
            <select
              id="auto-target"
              className="hw-select"
              value={volTarget}
              onChange={(e) => setVolTarget(e.target.value as MixTarget)}
            >
              {MIX_TARGETS.filter((t) => (isBus(t) ? project.buses[t].shown || project.volAuto?.[t] : t === "master" || channelUsed(project, t) || project.volAuto?.[t])).map((t) => (
                <option key={t} value={t}>
                  {project.volAuto?.[t] ? "● " : ""}
                  {t === "master" ? "Master" : isBus(t) ? `Bus ${project.buses[t].name}` : channelName(project, t)}
                </option>
              ))}
            </select>
          ) : (
            <select
              id="auto-target"
              className="hw-select"
              value={autoTarget}
              onChange={(e) => setAutoTarget(e.target.value as AutoTarget)}
            >
              {AUTO_TARGETS.filter((t) => t === "master" || channelUsed(project, t) || project.automation[t]).map((t) => (
                <option key={t} value={t}>
                  {project.automation[t] ? "● " : ""}
                  {t === "master" ? "Master" : channelName(project, t)}
                </option>
              ))}
            </select>
          )}
          <div className="hw-seg" role="group" aria-label="Disegna">
            {(
              [
                ["pen", "✎ Matita", "Matita: premi e trascina sopra le battute per disegnare la curva"],
                ["erase", "⌫ Gomma", "Gomma: trascina sopra le battute per togliere i punti"],
              ] as const
            ).map(([k, txt, tip]) => (
              <button
                key={k}
                type="button"
                className="hw-btn hw-btn--small"
                aria-pressed={tool === k}
                title={tip}
                onClick={() => setTool(tool === k ? "" : k)}
              >
                <span className="hw-btn-led" />
                {txt}
              </button>
            ))}
          </div>
          <div className="hw-seg" role="group" aria-label="Battute selezionate">
            <button type="button" className="hw-btn hw-btn--small" disabled={!sel} onClick={copy} title="Copia i punti delle battute selezionate (Ctrl+C)">
              Copia
            </button>
            <button
              type="button"
              className="hw-btn hw-btn--small"
              disabled={!sel || !clip}
              onClick={() => pasteAt(lo)}
              title="Incolla dalla prima battuta selezionata (Ctrl+V)"
            >
              Incolla
            </button>
            <button type="button" className="hw-btn hw-btn--small" disabled={!sel} onClick={duplicate} title="Ripete le battute selezionate subito dopo (Ctrl+D)">
              Duplica
            </button>
          </div>
          <button type="button" className="hw-btn hw-btn--small" disabled={!lane} onClick={clearLane}>
            Cancella
          </button>
        </div>
      </div>
      <div className="hw-auto-scroll" ref={autoScroll}>
      <div className="hw-auto-grid" ref={grid} style={{ "--bars": project.song.length } as React.CSSProperties}>
        {tool && (
          <div
            className="hw-auto-draw"
            data-tool={tool}
            aria-label={tool === "pen" ? "Disegna l'automazione" : "Cancella i punti"}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              draw(e.clientX, e.clientY, "start");
            }}
            onPointerMove={(e) => {
              if (last.current && e.currentTarget.hasPointerCapture(e.pointerId)) draw(e.clientX, e.clientY, "move");
            }}
            onPointerUp={() => (last.current = null)}
            onPointerCancel={() => (last.current = null)}
          />
        )}
        {/* la curva: il valore all'inizio di ogni battuta e come scorre fino alla successiva */}
        <svg
          className="hw-auto-curve"
          viewBox={`0 0 ${project.song.length} 2`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="1" x2={project.song.length} y2="1" className="hw-auto-zero" />
          {lane && (
            <polyline
              points={Array.from({ length: project.song.length + 1 }, (_, b) => {
                const v = laneValue(lane, Math.min(b, project.song.length - 1), autoBase);
                return `${b},${full ? 2 - 2 * v : 1 - v}`;
              }).join(" ")}
            />
          )}
        </svg>
        {project.song.map((_, b) => {
          const v = lane?.[b] ?? null;
          return (
            <div key={b} className="hw-auto-bar" data-now={songMode && playing && b === bar} data-point={v !== null} data-sel={b >= lo && b <= hi}>
              <input
                className="hw-auto-fader"
                type="range"
                min={autoMin}
                max={1}
                step={full ? 0.01 : 0.02}
                value={v ?? laneValue(lane, b, autoBase)}
                aria-label={`Battuta ${b + 1}: ${what} ${v === null ? "senza punto" : autoLabel(v)}`}
                onChange={(e) => setPoint(b, Number(e.target.value))}
                onDoubleClick={() => setPoint(b, null)}
              />
              <button
                type="button"
                className="hw-bar-num hw-auto-num"
                aria-pressed={b >= lo && b <= hi}
                aria-label={`Seleziona la battuta ${b + 1}`}
                onPointerDown={(e) => {
                  selecting.current = true;
                  setSel(e.shiftKey && sel ? { a: sel.a, b } : { a: b, b });
                }}
                onPointerEnter={(e) => {
                  if (selecting.current && e.buttons & 1) setSel((s) => (s ? { a: s.a, b } : { a: b, b }));
                }}
                onPointerUp={() => (selecting.current = false)}
              >
                {b + 1}
              </button>
              <span className="hw-value">{v === null ? "·" : autoLabel(v)}</span>
            </div>
          );
        })}
      </div>
      </div>
      <p className="hw-hint">
        {sel && (
          <>
            {lo === hi ? `Battuta ${lo + 1} selezionata` : `Battute ${lo + 1}–${hi + 1} selezionate`}: Ctrl+C copia, poi clic
            sulla battuta di arrivo e Ctrl+V; Ctrl+D ripete subito dopo, Canc toglie i punti, Esc deseleziona.{" "}
          </>
        )}
        {tool && (
          <>
            {tool === "pen"
              ? "Matita: premi e trascina sopra le battute, l'altezza è il valore (se vai veloce le battute in mezzo si riempiono in linea retta)."
              : "Gomma: trascina sopra le battute per togliere i punti."}{" "}
            Un gesto si annulla con un Ctrl+Z. Spegni la matita per tornare ai cursori.{" "}
          </>
        )}
        {isPlug ? (
          <>
            Plugin: una manopola di un plugin negli insert, battuta per battuta (in alto = al massimo). Esempio: il Mix
            del Riverbero che cresce nel break, il Cutoff dell&apos;Auto filter che si apre nella build. Le manopole che
            ricalcolano tutto (Bit, Drive, Durata del riverbero, Tempo del delay, Soglia e Max del De-esser) restano fisse.
            Se togli o cambi il plugin, la sua automazione se ne va.
          </>
        ) : isSend ? (
          <>
            Send: quanto di quel canale va nel riverbero, nel delay o in un bus, battuta per battuta. Esempio: il delay del
            lead che sale nell&apos;ultima battuta prima del drop (una &quot;coda&quot; di eco) e torna a 0 sul drop.
          </>
        ) : isVol ? (
          <>
            Volume: trascina un cursore per mettere un punto, doppio clic per toglierlo; tra due punti il volume
            scorre da solo (fade-in, fade-out). In alto = fader al massimo. Mute e Solo vincono sempre.
          </>
        ) : (
          <>
            Filtro: trascina un cursore per mettere un punto, doppio clic per toglierlo: tra due punti il filtro scorre
            da solo. In alto = si apre verso il passa-alto, in basso = si chiude (passa-basso), al centro spento.
            Esempio di build: battuta 5 in basso, battuta 8 al centro, drop alla 9.
          </>
        )}{" "}
        Suona in <strong>Song</strong> e nell&apos;export.
      </p>
    </section>
  );
}

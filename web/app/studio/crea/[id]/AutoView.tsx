"use client";

// La pagina Auto: le automazioni del filtro, del volume, dei send e delle manopole dei plugin. La corsia ha un punto
// per battito (AUTO_RES per battuta); la griglia Battute mostra una colonna per battuta (il suo primo battito),
// la griglia Battiti una colonna per battito, per i movimenti dentro la battuta.
import {
  AUTO_RES,
  AUTO_SHAPES,
  autoShape,
  type AutoShapeId,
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
import { useEffect, useRef, useState } from "react";
import { channelName, channelUsed } from "./ui";
import type { Studio } from "./useStudio";
import { Spiega } from "./Spiega";
import { MenuAzione } from "@/components/hw/MenuAzione";
import { useGriglia } from "@/components/hw/useGriglia";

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
    curve,
    setCurve,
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
  // la griglia: una colonna per battuta o per battito (scelta salvata nel browser)
  const [grain, setGrain] = useState<"bar" | "beat">("bar");
  useEffect(() => {
    if (localStorage.getItem("ds-auto-griglia") === "beat") setGrain("beat");
  }, []);
  const pickGrain = (g: "bar" | "beat") => {
    setGrain(g);
    setSel(null);
    localStorage.setItem("ds-auto-griglia", g);
  };
  const span = grain === "bar" ? AUTO_RES : 1; // battiti per colonna
  const beats = project.song.length * AUTO_RES;
  const units = beats / span;
  const colName = (u: number) => {
    const i = u * span;
    const b = Math.floor(i / AUTO_RES) + 1;
    return grain === "bar" ? `battuta ${b}` : `battuta ${b}, battito ${(i % AUTO_RES) + 1}`;
  };
  // Matita e Gomma (come le automation clip di FL): premi e trascini sopra le battute
  const [tool, setTool] = useState<"" | "pen" | "erase" | "bend">("");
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
  const tap = useRef<{ x: number; y: number } | null>(null);
  const draw = (x: number, y: number, gesture: "start" | "move") => {
    const at = pointAt(x, y);
    if (!at) return;
    const from = gesture === "move" && last.current ? last.current : at;
    // le battute saltate muovendo veloce: in linea retta dall'ultimo punto
    const pts: [number, number | null][] = [];
    const dir = at.b >= from.b ? 1 : -1;
    for (let b = from.b; b !== at.b + dir; b += dir) {
      const k = at.b === from.b ? 1 : (b - from.b) / (at.b - from.b);
      if (tool === "erase") for (let j = 0; j < span; j++) pts.push([b * span + j, null]); // la gomma toglie tutta la colonna
      else pts.push([b * span, Math.round((from.v + (at.v - from.v) * k) * 100) / 100]);
    }
    setPoints(pts, gesture);
    last.current = at;
  };

  // Curva trascinando (lo strumento ◠ Curva, o Alt + trascina come in FL): premi su un tratto tra due punti e trascini su o
  // giù, la riga si piega verso il puntatore. La posizione lungo la riga viene dalla x (ogni battito sta al centro della
  // sua colonna, come nel disegno della curva).
  const bend = useRef<{ p: number; k0: number; y0: number; sign: number } | null>(null);
  const segAt = (x: number) => {
    const bars = [...(grid.current?.querySelectorAll<HTMLElement>(".hw-auto-bar") ?? [])];
    if (!bars.length || !lane) return null;
    let b = bars.findIndex((el) => x < el.getBoundingClientRect().right + 2.5);
    if (b < 0) b = bars.length - 1;
    const r = bars[b].getBoundingClientRect();
    const pos = (b + Math.max(0, Math.min(1, (x - r.left) / r.width)) - 0.5) * span;
    let p = -1;
    for (let i = 0; i < lane.length && i <= pos; i++) if (lane[i] != null) p = i;
    const next = p < 0 ? -1 : lane.findIndex((v, i) => i > p && v != null);
    if (p < 0 || next < 0) return null;
    // in un tratto che sale la riga va su con una curva negativa (veloce, poi si assesta); in uno che scende, positiva
    return { p, sign: (lane[next] as number) >= (lane[p] as number) ? -1 : 1 };
  };
  const bendStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!(tool === "bend" || (e.altKey && !tool)) || (e.target as HTMLElement).closest(".hw-auto-num")) return; // i numeri selezionano
    e.preventDefault();
    e.stopPropagation();
    const seg = segAt(e.clientX);
    if (!seg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    bend.current = { ...seg, k0: curve?.[seg.p] ?? 0, y0: e.clientY };
    setCurve([seg.p], bend.current.k0, "start");
  };
  const bendMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const g = bend.current;
    if (!g) return;
    const k = Math.max(-1, Math.min(1, g.k0 + ((g.y0 - e.clientY) / 100) * g.sign));
    setCurve([g.p], Math.round(k * 20) / 20, "move");
  };

  // Selezione di colonne (sui numeri) e copia/incolla, come nella playlist di FL. Gli appunti tengono la forma in 0–1 (dal
  // basso all'alto della corsia), così un build del filtro si incolla anche sul volume o su un send; sono sempre a
  // battiti, quindi si copia con una griglia e si incolla con l'altra. sel è in colonne.
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  // u = i valori in 0–1 battito per battito, c = le curve dei tratti (battiti dall'inizio del tratto copiato)
  const [clip, setClip] = useState<{ u: (number | null)[]; c: Record<number, number> } | null>(null);
  const selecting = useRef(false);
  // da tastiera i cursori sono una fermata del Tab e i numeri un'altra: ← → cambiano colonna, sui cursori ↑ ↓ il valore,
  // sui numeri Invio seleziona e Maiusc+Invio allunga la selezione
  const cursori = useGriglia({ cella: "[data-fader]", nativi: ["ArrowUp", "ArrowDown", "Home", "End", "PageUp", "PageDown"] });
  const numeri = useGriglia({ cella: "[data-num]" });
  const lo = sel ? Math.min(sel.a, sel.b) : -1;
  const hi = sel ? Math.max(sel.a, sel.b) : -1;
  const toU = (v: number) => (v - autoMin) / (1 - autoMin);
  const fromU = (u: number) => Math.round((autoMin + u * (1 - autoMin)) * 100) / 100;
  const selected = () => {
    const u = Array.from({ length: (hi - lo + 1) * span }, (_, i) => {
      const v = lane?.[lo * span + i] ?? null;
      return v === null ? null : toU(v);
    });
    const c: Record<number, number> = {};
    u.forEach((_, i) => curve?.[lo * span + i] !== undefined && (c[i] = curve[lo * span + i]));
    return { u, c };
  };
  const copy = () => sel && setClip(selected());
  const pasteAt = (at: number, what = clip) => {
    if (!what || at >= units) return;
    const from = at * span;
    setPoints(
      what.u.map((u, i) => [from + i, u === null ? null : fromU(u)]),
      "start",
      what.u.map((_, i) => [from + i, what.c[i] ?? null]),
    );
    setSel({ a: at, b: Math.min(units - 1, at + Math.ceil(what.u.length / span) - 1) });
  };
  // Curva: i tratti che partono da un punto delle colonne selezionate (e hanno un punto dopo)
  const segs = sel
    ? Array.from({ length: (hi - lo + 1) * span }, (_, i) => lo * span + i).filter(
        (i) => lane?.[i] != null && !!lane?.slice(i + 1).some((x) => x !== null),
      )
    : [];
  const segCurve = segs.length ? (curve?.[segs[0]] ?? 0) : 0;
  // Forme pronte: si stendono sulle colonne selezionate al posto dei punti che c'erano, tra un basso e un alto che hanno
  // senso per la corsia (il filtro da quasi chiuso a spento, il volume fino al fader, il send almeno a metà)
  const shapeRange: [number, number] = isPlug ? [0, 1] : isSend ? [0, Math.max(autoBase, 0.5)] : isVol ? [0, autoBase > 0 ? autoBase : 0.8] : [-0.84, 0];
  const applyShape = (id: AutoShapeId) => {
    if (!sel) return;
    const n = (hi - lo + 1) * span;
    const { v, c } = autoShape(id, n, ...shapeRange);
    const from = lo * span;
    setPoints(
      v.map((x, i) => [from + i, x]),
      "start",
      v.map((_, i) => [from + i, c[i] ?? null]),
    );
  };
  const curveShort = (k: number) => (Math.abs(k) < 0.01 ? "dritta" : k > 0 ? "lenta" : "veloce");
  const curveWord = (k: number) => (Math.abs(k) < 0.01 ? "dritta" : k > 0 ? "lenta, poi sale di colpo" : "veloce, poi si assesta");
  const duplicate = () => {
    if (!sel) return;
    const what = selected();
    setClip(what);
    pasteAt(hi + 1, what);
  };
  const erase = () => sel && setPoints(Array.from({ length: (hi - lo + 1) * span }, (_, i) => [lo * span + i, null]), "start");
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
          <div className="hw-seg" role="group" aria-label="Griglia">
            {(
              [
                ["bar", "Battute", "Una colonna per battuta"],
                ["beat", "Battiti", "Una colonna per battito: i movimenti dentro la battuta"],
              ] as const
            ).map(([k, txt, tip]) => (
              <button key={k} type="button" className="hw-btn hw-btn--small" aria-pressed={grain === k} title={tip} onClick={() => pickGrain(k)}>
                <span className="hw-btn-led" />
                {txt}
              </button>
            ))}
          </div>
          <button type="button" className="hw-btn hw-btn--small" disabled={!lane} onClick={clearLane}>
            Cancella
          </button>
          <div className="hw-seg" role="group" aria-label="Disegna">
            {(
              [
                ["pen", "✎ Matita", "Matita: premi e trascina sopra le battute per disegnare la curva"],
                ["erase", "⌫ Gomma", "Gomma: trascina sopra le battute per togliere i punti"],
                ["bend", "◠ Curva", "Curva: premi su un tratto tra due punti e trascina su o giù per piegarlo (anche Alt + trascina, senza strumento)"],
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
          {/* Forma e Curva restano sempre al loro posto (spente senza selezione): se comparissero, la barra andrebbe a capo e la
              griglia scenderebbe mentre trascini sui numeri */}
          <MenuAzione
            className="hw-select hw-auto-forma"
            disabled={!sel}
            aria-label="Forma sulle battute selezionate"
            title="Stende una forma già fatta sulle battute selezionate, al posto dei punti che c'erano (un Ctrl+Z la toglie)"
            vuoto="Forma…"
            voci={AUTO_SHAPES.map((f) => ({ value: f.id, label: `${f.nome}: ${f.info}` }))}
            onScegli={(v) => applyShape(v as AutoShapeId)}
          />
          <label className="hw-auto-curva" title="La forma dei tratti che partono dalle battute selezionate, come la tensione nelle automation clip di FL: lenta = parte piano e arriva di colpo, veloce = arriva subito e si assesta. Doppio clic: dritta">
            <span className="hw-label">Curva</span>
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={segCurve}
              disabled={!segs.length}
              aria-label="Curva dei tratti selezionati"
              aria-valuetext={curveWord(segCurve)}
              onChange={(e) => setCurve(segs, Number(e.target.value))}
              onDoubleClick={() => setCurve(segs, 0)}
            />
            <span className="hw-value">{segs.length ? curveShort(segCurve) : "—"}</span>
          </label>
        </div>
      </div>
      <div className="hw-auto-scroll" ref={autoScroll}>
      <div
        className="hw-auto-grid"
        ref={(el) => {
          grid.current = el;
          cursori.ref.current = el;
          numeri.ref.current = el;
        }}
        onFocus={(e) => {
          cursori.onFocus(e);
          numeri.onFocus(e);
        }}
        onKeyDown={(e) => {
          cursori.onKeyDown(e);
          numeri.onKeyDown(e);
        }}
        data-grain={grain}
        style={{ "--bars": units } as React.CSSProperties}
        onPointerDownCapture={bendStart}
        onPointerMove={bendMove}
        onPointerUp={() => (bend.current = null)}
        onPointerCancel={() => (bend.current = null)}
      >
        {!tool && (
          // col dito, senza strumento: un tocco mette il punto, una strisciata scorre la pagina (lo strato c'è solo sugli
          // schermi touch, sopra i cursori; prima scorrendo la pagina Auto il dito metteva punti)
          <div
            className="hw-auto-tap"
            aria-hidden="true"
            onPointerDown={(e) => (tap.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={(e) => {
              const t = tap.current;
              tap.current = null;
              if (!t || Math.hypot(e.clientX - t.x, e.clientY - t.y) > 10) return;
              draw(e.clientX, e.clientY, "start");
              last.current = null;
            }}
            onPointerCancel={() => (tap.current = null)}
          />
        )}
        {tool && (
          <div
            className="hw-auto-draw"
            data-tool={tool}
            aria-label={tool === "pen" ? "Disegna l'automazione" : tool === "bend" ? "Piega la curva" : "Cancella i punti"}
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
        {/* la curva: il valore a ogni battito e come scorre fino al successivo */}
        <svg className="hw-auto-curve" viewBox={`0 0 ${beats} 2`} preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="1" x2={beats} y2="1" className="hw-auto-zero" />
          {lane && (
            <polyline
              // ogni battito al centro della sua colonna (con le Battute il primo battito sta al centro della battuta)
              // quattro campioni per battito, così si vede la curva
              points={Array.from({ length: beats * 4 + 2 }, (_, k) => {
                const i = Math.max(0, Math.min(beats - 1, (k - 1) / 4));
                const v = laneValue(lane, i / AUTO_RES, autoBase, curve);
                const x = k === 0 ? 0 : k === beats * 4 + 1 ? beats : Math.min(beats, i + span / 2);
                return `${x},${full ? 2 - 2 * v : 1 - v}`;
              }).join(" ")}
            />
          )}
        </svg>
        {Array.from({ length: units }, (_, b) => {
          const i = b * span; // il battito della colonna
          const v = lane?.[i] ?? null;
          // con la griglia a battute la colonna ha un punto anche se è su un altro battito della battuta
          const has = v !== null || (span > 1 && !!lane?.slice(i, i + span).some((x) => x !== null));
          const beat = i % AUTO_RES;
          const name = colName(b);
          return (
            <div
              key={b}
              className="hw-auto-bar"
              data-b={i}
              data-beat={grain === "beat" ? beat + 1 : undefined}
              data-now={songMode && playing && Math.floor(i / AUTO_RES) === bar && (grain === "bar" || beat === Math.floor((studio.step % 16) / 4))}
              data-point={has}
              data-sel={b >= lo && b <= hi}
            >
              <input
                className="hw-auto-fader"
                data-fader
                data-k={`f${b}`}
                type="range"
                min={autoMin}
                max={1}
                step={full ? 0.01 : 0.02}
                value={v ?? laneValue(lane, i / AUTO_RES, autoBase, curve)}
                aria-label={`${name[0].toUpperCase()}${name.slice(1)}: ${what} ${v === null ? "senza punto" : autoLabel(v)}`}
                onChange={(e) => setPoint(i, Number(e.target.value))}
                onDoubleClick={() => setPoints(Array.from({ length: span }, (_, j) => [i + j, null]))}
              />
              <button
                type="button"
                className="hw-bar-num hw-auto-num"
                data-num
                data-k={`n${b}`}
                aria-pressed={b >= lo && b <= hi}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey) return;
                  e.preventDefault();
                  setSel(e.shiftKey && sel ? { a: sel.a, b } : { a: b, b });
                }}
                aria-label={`Seleziona la ${name}`}
                onPointerDown={(e) => {
                  // col dito il browser tiene il tocco sul primo numero: lo libero, così gli altri sentono il dito che passa
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
                  selecting.current = true;
                  setSel(e.shiftKey && sel ? { a: sel.a, b } : { a: b, b });
                }}
                onPointerEnter={(e) => {
                  if (selecting.current && e.buttons & 1) setSel((s) => (s ? { a: s.a, b } : { a: b, b }));
                }}
                onPointerUp={() => (selecting.current = false)}
              >
                {beat === 0 ? Math.floor(i / AUTO_RES) + 1 : `·${beat + 1}`}
              </button>
              <span className="hw-value">{v === null ? "·" : autoLabel(v)}</span>
            </div>
          );
        })}
      </div>
      </div>
      <Spiega>
        {sel && (
          <>
            {lo === hi ? `Selezionata la ${colName(lo)}` : `Selezionato dalla ${colName(lo)} alla ${colName(hi)}`}: Ctrl+C copia, poi
            clic sul punto di arrivo e Ctrl+V; Ctrl+D ripete subito dopo, Canc toglie i punti, Esc deseleziona; Forma stende un build, una pompa o un taglio già fatti, Curva cambia la forma dei tratti che partono da qui.{" "}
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
            Esempio di build: battuta 5 in basso, battuta 8 al centro, drop alla 9. Con la griglia <strong>Battiti</strong>{" "}
            metti un punto su ogni battito: un filtro che si apre e chiude dentro la battuta, un volume che pompa.
          </>
        )}{" "}
        Suona in <strong>Song</strong> e nell&apos;export.
        <span className="hw-touch-only">
          {" "}
          Col dito: un tocco su una colonna mette il punto (scorrendo non cambi niente), con la <strong>Matita</strong> trascini, con
          la <strong>Gomma</strong> togli.
        </span>
      </Spiega>
    </section>
  );
}

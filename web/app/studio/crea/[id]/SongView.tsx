"use client";

// La pagina Song: la canzone battuta per battuta, il pennello dei pattern e il marker di partenza. Sotto ogni battuta le
// clip audio che suonano lì (tracce Audio 1–4, ClipAudio.tsx). Si selezionano più battute (modo Seleziona, o Ctrl/Maiusc+clic)
// per copiarle, incollarle, duplicarle o svuotarle, come nella Playlist di FL.
import { useEffect, useRef, useState } from "react";
import {
  AUDIO_TRACKS,
  AUTO_SHAPES,
  type AutoShapeId,
  MAX_CLIPS,
  clipEndBar,
  MAX_SONG_BARS,
  MIN_SONG_BARS,
  barOf,
  isEmptyPattern,
  patBars,
  type AutoClip,
  type Slot,
  copyAuto,
  slotColor,
  songLength,
  songSeconds,
} from "@/lib/daw/project";
import { keyName } from "@/lib/daw/scale";
import { ClipAudio } from "./ClipAudio";
import { ClipOnda } from "./ClipOnda";
import { RegistraAudio } from "./RegistraAudio";
import { clock } from "./ui";
import type { Studio } from "./useStudio";
import { Spiega } from "./Spiega";
import { MenuAzione } from "@/components/hw/MenuAzione";
import { useGriglia } from "@/components/hw/useGriglia";

export function SongView({ studio }: { studio: Studio }) {
  const {
    addBars,
    bar,
    brush,
    chooseStart,
    effStart,
    paintBar,
    songWrite,
    songClear,
    songShape,
    playing,
    project,
    removeBars,
    setBrush,
    setSongMode,
    shown,
    songMode,
    addClip,
    setClip,
    removeClip,
    previewClip,
    tuneClip,
    untuneClip,
    engine,
    audioRec,
    openAudioRec,
    closeAudioRec,
  } = studio;
  // il pannello della clip aperto: "new" = scegli una registrazione, altrimenti l'id della clip
  const [clipOpen, setClipOpen] = useState<string | null>(null);
  const clips = project.clips ?? [];
  const open = clipOpen && clipOpen !== "new" ? clips.find((c) => c.id === clipOpen) : undefined;
  // Trascinare una clip (come nella Playlist di FL): ricordo in quale battuta della clip l'hai presa e la sposto sotto il
  // puntatore. Un clic senza movimento apre il pannello.
  const drag = useRef<{ id: string; grab: number; bar: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const songBars = project.song.length;
  const clipDown = (e: React.PointerEvent, id: string, clipBar: number, b: number) => {
    if (e.button !== 0) return;
    dragged.current = false;
    drag.current = { id, grab: b - clipBar, bar: clipBar, moved: false };
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-bar]");
      if (!d || !cell) return;
      const want = Math.max(0, Math.min(songBars - 1, Number(cell.dataset.bar) - d.grab));
      if (want === d.bar) return;
      d.bar = want;
      d.moved = true;
      setClip(d.id, { bar: want });
    };
    const up = () => {
      dragged.current = !!drag.current?.moved;
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  // Selezione di battute: con Seleziona acceso il clic (e il trascinamento) seleziona invece di dipingere; sempre,
  // Ctrl+clic inizia una selezione e Maiusc+clic la allunga fino a lì. Gli appunti sono i pattern delle battute.
  const [selMode, setSelMode] = useState(false);
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);
  // gli appunti: i pattern delle battute e, con "+ Automazioni" acceso quando hai copiato, i punti delle corsie
  const [copied, setCopied] = useState<{ slots: (Slot | null)[]; auto?: AutoClip } | null>(null);
  const [withAuto, setWithAuto] = useState(false);
  useEffect(() => {
    if (localStorage.getItem("ds-song-auto") === "1") setWithAuto(true);
  }, []);
  const toggleAuto = () => {
    localStorage.setItem("ds-song-auto", withAuto ? "0" : "1");
    setWithAuto(!withAuto);
  };
  const selecting = useRef(false);
  // da tastiera le battute sono una fermata del Tab: ← → tra le battute, ↑ ↓ tra numeri, pattern e clip; Invio dipinge
  // (con ⬚ Seleziona seleziona), Maiusc+Invio allunga la selezione fin lì
  const griglia = useGriglia();
  const lo = sel ? Math.min(sel.a, sel.b) : -1;
  const hi = sel ? Math.max(sel.a, sel.b) : -1;
  const hint = sel
    ? (lo === hi ? `Battuta ${lo + 1}` : `Battute ${lo + 1}–${hi + 1}`) +
      (copied
        ? ` · in memoria ${copied.slots.length} ${copied.slots.length === 1 ? "battuta" : "battute"}${copied.auto && Object.keys(copied.auto).length ? " con le automazioni" : ""}`
        : "")
    : "";
  const picked = () => ({ slots: project.song.slice(lo, hi + 1), auto: withAuto ? copyAuto(project, lo, hi) : undefined });
  const pasteAt = (at: number, what = copied) => {
    if (!what || at >= MAX_SONG_BARS) return;
    songWrite(at, what.slots, what.auto);
    setSel({ a: at, b: Math.min(MAX_SONG_BARS - 1, at + what.slots.length - 1) });
  };
  const copy = () => sel && setCopied(picked());
  const duplicate = () => {
    if (!sel) return;
    const what = picked();
    setCopied(what);
    pasteAt(hi + 1, what);
  };
  const erase = () => sel && songClear(lo, hi, withAuto);
  const barDown = (e: React.PointerEvent, b: number) => {
    if (e.button !== 0) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (!selMode && !ctrl && !e.shiftKey) return; // il clic normale dipinge (onClick)
    // sul touch il dito resta "attaccato" al primo pulsante: lo stacco, così trascinando si selezionano anche le altre
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    selecting.current = true;
    setSel(e.shiftKey && sel ? { a: sel.a, b } : { a: b, b });
    // la battuta sotto il dito (o il mouse) mentre si muove: non dipende da chi riceve gli eventi
    const move = (ev: PointerEvent) => {
      const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>(".hw-bar-cell[data-bar]");
      if (!selecting.current || !cell) return;
      const to = Number(cell.dataset.bar);
      setSel((x) => (x ? (x.b === to ? x : { a: x.a, b: to }) : { a: to, b: to }));
    };
    const up = () => {
      selecting.current = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const barClick = (e: React.MouseEvent, b: number) => {
    if (selMode || e.ctrlKey || e.metaKey || e.shiftKey) return; // ha già selezionato in barDown
    setSel(null);
    paintBar(b);
  };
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
    e.stopPropagation(); // non arriva alla tastiera dello studio (pad, Play, scorciatoie del browser)
  };
  // le righe delle tracce che hanno almeno una clip (le altre non occupano spazio)
  const tracks = AUDIO_TRACKS.filter((t) => clips.some((c) => c.track === t));
  return (
    <section className="hw-panel hw-song" data-panel="song" aria-label="Arrangiamento" onKeyDown={onKey}>
      <div className="hw-seq-head">
        <h2 className="hw-title">
          Song · {songLength(project)} battute · {clock(songSeconds(project))}
        </h2>
        <div className="hw-patterns" role="group" aria-label="Lunghezza della canzone">
          <button
            type="button"
            className="hw-btn hw-btn--small"
            disabled={project.song.length >= MAX_SONG_BARS}
            onClick={() => addBars(4)}
            aria-label="+4 battute alla canzone"
            title="Allunga la canzone di 4 battute"
          >
            +4
          </button>
          <button
            type="button"
            className="hw-btn hw-btn--small"
            disabled={project.song.length >= MAX_SONG_BARS}
            onClick={() => addBars(8)}
            aria-label="+8 battute alla canzone"
            title="Allunga la canzone di 8 battute"
          >
            +8
          </button>
          <button
            type="button"
            className="hw-btn hw-btn--small"
            disabled={project.song.length <= MIN_SONG_BARS}
            onClick={removeBars}
            aria-label="−4 battute: togli le ultime quattro"
            title="Togli le ultime 4 battute della canzone"
          >
            −4
          </button>
          <button
            type="button"
            className="hw-btn hw-btn--small"
            data-tour="clip"
            disabled={clips.length >= MAX_CLIPS}
            title="Una registrazione (I miei sample) che parte dal marker ▶ e suona tutta"
            onClick={() => setClipOpen("new")}
          >
            + Audio
          </button>
          <button
            type="button"
            className="hw-btn hw-btn--small"
            disabled={clips.length >= MAX_CLIPS}
            title="Canta o suona sopra la canzone: diventa una clip che parte dal marker ▶"
            onClick={() => {
              // la prima traccia senza clip sotto il marker
              const at = effStart;
              const free = AUDIO_TRACKS.find((t) => !clips.some((c) => c.track === t && c.bar <= at && at < clipEndBar(c, project.bpm)));
              openAudioRec(free ?? AUDIO_TRACKS[0]);
            }}
          >
            ● Registra audio
          </button>
        </div>
        <div className="hw-patterns" role="group" aria-label="Modalità">
          <button type="button" className="hw-btn hw-btn--small" aria-pressed={!songMode} onClick={() => setSongMode(false)}>
            <span className="hw-btn-led" />
            Pattern
          </button>
          <button type="button" className="hw-btn hw-btn--small" aria-pressed={songMode} onClick={() => setSongMode(true)}>
            <span className="hw-btn-led" />
            Song
          </button>
        </div>
      </div>
      <div className="hw-patterns hw-song-sel" role="group" aria-label="Battute selezionate">
        <button
          type="button"
          className="hw-btn hw-btn--small"
          aria-pressed={selMode}
          title="Clic o trascina sulle battute per selezionarle (anche con Ctrl+clic, Maiusc+clic = fino a lì)"
          onClick={() => setSelMode(!selMode)}
        >
          <span className="hw-btn-led" />
          ⬚ Seleziona
        </button>
        <button
          type="button"
          className="hw-btn hw-btn--small"
          aria-pressed={withAuto}
          title="Copia, Incolla, Duplica e Svuota portano anche i punti di automazione (filtro, volume, send, plugin) di quelle battute"
          onClick={toggleAuto}
        >
          <span className="hw-btn-led" />+ Automazioni
        </button>
        <button type="button" className="hw-btn hw-btn--small" disabled={!sel} onClick={copy} title="Copia i pattern delle battute selezionate (Ctrl+C)">
          Copia
        </button>
        <button
          type="button"
          className="hw-btn hw-btn--small"
          disabled={!sel || !copied}
          onClick={() => pasteAt(lo)}
          title="Incolla dalla prima battuta selezionata (Ctrl+V)"
        >
          Incolla
        </button>
        <button type="button" className="hw-btn hw-btn--small" disabled={!sel} onClick={duplicate} title="Ripete le battute selezionate subito dopo (Ctrl+D)">
          Duplica
        </button>
        <button type="button" className="hw-btn hw-btn--small" disabled={!sel} onClick={erase} title="Svuota le battute selezionate (Canc)">
          Svuota
        </button>
        <MenuAzione
          className="hw-select hw-auto-forma"
          disabled={!sel}
          aria-label="Forma del filtro del master sulle battute selezionate"
          title="Una forma pronta sul filtro del master nelle battute selezionate (la trovi poi in Auto, Filtro, Master)"
          vuoto="Filtro…"
          voci={AUTO_SHAPES.filter((f) => f.id !== "pompa").map((f) => ({ value: f.id, label: `${f.nome}: ${f.info}` }))}
          onScegli={(v) => sel && songShape(v as AutoShapeId, lo, hi)}
        />
        {/* sempre al suo posto: se comparisse con la selezione la barra andrebbe a capo e le battute scenderebbero mentre trascini */}
        <span className="hw-hint" title={hint || undefined}>
          {hint || "\u00a0"}
        </span>
      </div>
      <div className="hw-brushes" role="group" aria-label="Pattern da mettere nella canzone">
        <span className="hw-label">Pennello</span>
        {shown.map((s) => (
          <button
            key={s}
            type="button"
            className="hw-btn hw-btn--small hw-brush"
            data-c={slotColor(s)}
            data-empty={isEmptyPattern(project.patterns[s])}
            aria-pressed={brush === s}
            title={isEmptyPattern(project.patterns[s]) ? `Pattern ${s} (vuoto)` : `Pattern ${s}`}
            onClick={() => setBrush(s)}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="hw-song-bars" ref={griglia.ref} onFocus={griglia.onFocus} onKeyDown={griglia.onKeyDown}>
        {project.song.map((s, b) => (
          <div key={b} className="hw-bar-cell" data-start={b === effStart} data-bar={b} data-sel={b >= lo && b <= hi}>
            <button
              type="button"
              className="hw-bar-mark"
              data-cella={`m${b}`}
              data-fila="inizio"
              aria-pressed={b === effStart}
              aria-label={
                b === effStart && b > 0
                  ? `La canzone parte dalla battuta ${b + 1}. Clic per tornare alla 1`
                  : `Fai partire la canzone dalla battuta ${b + 1}`
              }
              onClick={() => chooseStart(b)}
            >
              {b === effStart ? "▶" : ""}
              {b + 1}
            </button>
            <button
              type="button"
              className="hw-bar"
              data-cella={`b${b}`}
              data-fila="pattern"
              data-slot={s ?? "none"}
              data-c={s ? slotColor(s) : undefined}
              data-now={songMode && playing && b === bar}
              data-sel-mode={selMode || undefined}
              aria-label={`Battuta ${b + 1}: ${s ? `pattern ${s}` : "vuota"}. Clic: ${selMode ? "seleziona" : s === brush ? "svuota" : `metti ${brush}`}`}
              onPointerDown={(e) => barDown(e, b)}
              onPointerEnter={(e) => {
                if (selecting.current && e.buttons & 1) setSel((x) => (x ? { a: x.a, b } : { a: b, b }));
              }}
              onPointerUp={() => (selecting.current = false)}
              onClick={(e) => barClick(e, b)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || !(selMode || e.shiftKey)) return;
                e.preventDefault(); // niente clic: seleziona invece di dipingere
                setSel(e.shiftKey && sel ? { a: sel.a, b } : { a: b, b });
              }}
            >
              <span className="hw-bar-slot">
                {s ?? "–"}
                {s && patBars(project.patterns[s]) > 1 && <sub>{barOf(project, project.song, b) + 1}</sub>}
              </span>
            </button>
            {tracks.map((t) => {
              const c = clips.find((x) => x.track === t && b >= x.bar && b < clipEndBar(x, project.bpm));
              if (!c) return <span key={t} className="hw-clip" data-empty="true" />;
              const first = b === c.bar;
              const last = b === clipEndBar(c, project.bpm) - 1;
              return (
                <button
                  key={t}
                  type="button"
                  className="hw-clip"
                  data-cella={`${t}-${b}`}
                  data-fila={t}
                  data-track={t}
                  data-first={first}
                  data-last={last}
                  aria-label={`Clip audio ${c.nome}, Audio ${AUDIO_TRACKS.indexOf(t) + 1}, battuta ${b + 1}. Apri`}
                  title={`${c.nome} · trascina per spostarla, clic per aprirla`}
                  onPointerDown={(e) => clipDown(e, c.id, c.bar, b)}
                  onClick={() => {
                    if (dragged.current) dragged.current = false;
                    else setClipOpen(c.id);
                  }}
                >
                  <ClipOnda clip={c} bar={b} bpm={project.bpm} />
                  {first && <span className="hw-clip-nome">{c.nome}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {clipOpen && (
        <ClipAudio
          clip={open}
          bpm={project.bpm}
          songBars={project.song.length}
          at={effStart}
          onAdd={(r) => {
            const id = addClip(r, effStart);
            setClipOpen(id);
          }}
          onChange={(patch) => open && setClip(open.id, patch)}
          onRemove={() => open && removeClip(open.id)}
          onPreview={() => open && previewClip(open.id)}
          onStop={() => engine().stopPreview()}
          onClose={() => setClipOpen(null)}
          scala={project.key ? keyName(project.key) : null}
          onTune={(forza, ms) => (open ? tuneClip(open.id, forza, ms) : Promise.resolve({ errore: "La clip non c'è più." }))}
          onUntune={() => open && untuneClip(open.id)}
        />
      )}
      {audioRec && (
        <RegistraAudio
          studio={studio}
          onDone={(id) => {
            closeAudioRec();
            setClipOpen(id);
          }}
        />
      )}
      <Spiega>
        Scegli il <strong>pennello</strong> (un pattern) e clicca le battute per metterlo; un clic su una battuta che ha
        già quel pattern la svuota. Clic sul <strong>numero</strong> di una battuta: la canzone parte da lì (▶) e a fine
        canzone torna lì; clic di nuovo per tornare alla 1. <strong>+4</strong> e <strong>+8</strong> allungano la canzone
        (fino a {MAX_SONG_BARS} battute), <strong>−4</strong> toglie le ultime quattro. In <strong>Song</strong> suona la
        canzone dal marker ▶; in <strong>Pattern</strong> solo il pattern che stai modificando, in loop.
        Con <strong>+ Audio</strong> metti una registrazione (una voce, un giro di chitarra) che parte dal marker ▶ e suona
        tutta: la vedi sotto le battute; trascinala per spostarla, clic per tagliarla, metterla a tempo, sfumarla o cambiarne il volume. Le clip suonano solo in Song.
        Con <strong>● Registra audio</strong> canti o suoni sopra la canzone (in cuffia): allo Stop diventa una clip.
        Con <strong>⬚ Seleziona</strong> (o Ctrl+clic, Maiusc+clic = fino a lì) scegli più battute: Ctrl+C copia, clic sulla
        battuta di arrivo e Ctrl+V incolla (la canzone si allunga se serve), Ctrl+D ripete subito dopo, Canc svuota, Esc
        deseleziona. Con <strong>+ Automazioni</strong> acceso porta con sé anche filtro, volume, send e plugin di quelle battute
        (un build copiato con il suo filtro); spento, solo i pattern. Il menu <strong>Filtro…</strong> mette una forma pronta sul filtro del
        master delle battute selezionate: Build prima del drop, Discesa, Onda o Taglio sull&apos;ultimo battito (poi la ritocchi in Auto).
      </Spiega>
    </section>
  );
}

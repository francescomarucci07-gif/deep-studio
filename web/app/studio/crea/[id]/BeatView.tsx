"use client";

// La pagina Beat: lo step sequencer con batteria, Sample, Bass, Lead, Lead 2 e Chord, pattern, lunghezza e velocity.
import { useState } from "react";
import { useGriglia } from "@/components/hw/useGriglia";
import { DRUMS, LEADS, LEAD_LABEL, NOTE_PREFIX, SAMPLE_CHANNELS, STEPS, chordName, noteName, type SampleCh } from "@/lib/daw/project";
import { SampleCanale } from "./SampleCanale";
import type { Studio } from "./useStudio";

export function BeatView({ studio }: { studio: Studio }) {
  const {
    barControls,
    beatCols,
    chooseView,
    clearPattern,
    cols,
    duplicate,
    editing,
    engine,
    firstFree,
    holds,
    openRoll,
    pat,
    patternButtons,
    playingSlot,
    setRoll,
    setVelMode,
    setVelShown,
    soloButton,
    step,
    toggleDrum,
    toggleSample,
    assignSample,
    setSampleSlot,
    removeSample,
    missingSamples,
    project,
    velBar,
    velMode,
    velProps,
    velShown,
  } = studio;
  // il pannello del canale Sample aperto (scegli il sample, taglio, tono)
  const [smpOpen, setSmpOpen] = useState<SampleCh | null>(null);
  const griglia = useGriglia(); // da tastiera: una fermata del Tab, frecce tra i colpi
  const used = SAMPLE_CHANNELS.filter((c) => project.samples?.[c]);
  const free = SAMPLE_CHANNELS.find((c) => !project.samples?.[c]);
  const smpLabel = (c: SampleCh) => `Sample ${SAMPLE_CHANNELS.indexOf(c) + 1}`;
  return (
    <section className="hw-panel hw-seq" data-panel="beat" aria-label="Step sequencer">
      <div className="hw-seq-head">
        <h2 className="hw-title">Beat · Pattern {editing}</h2>
        <div className="hw-patterns" role="group" aria-label="Pattern da modificare">
          {patternButtons}
          <button type="button" className="hw-btn hw-btn--small" disabled={!firstFree} onClick={duplicate}>
            Duplica{firstFree ? ` → ${firstFree}` : ""}
          </button>
          <button type="button" className="hw-btn hw-btn--small" onClick={clearPattern}>
            Svuota
          </button>
          {barControls}
          <button
            type="button"
            className="hw-btn hw-btn--small hw-vel-btn"
            aria-pressed={velMode}
            title="Velocity: la forza di ogni colpo e nota. Acceso: trascina su e giù sui colpi (80% = normale, 100% = accento)"
            onClick={() => {
              setVelMode(!velMode);
              setVelShown(null);
            }}
          >
            <span className="hw-btn-led" />
            {velMode && velShown !== null ? `Vel ${velShown}%` : "Vel"}
          </button>

        </div>
      </div>
      <div className="hw-seq-grid" ref={griglia.ref} onFocus={griglia.onFocus} onKeyDown={griglia.onKeyDown}>
        {DRUMS.map(({ id: d, label }) => (
          <div key={d} className="hw-seq-row" data-row={d} data-riga>
            <div className="hw-seq-label">
              <button type="button" className="hw-seq-name" onClick={() => void engine().preview(d)}>
                {label}
              </button>
              {soloButton(d, label)}
            </div>
            {cols.map((i) => [pat.drums[d][i], i] as const).map(([on, i]) => (
              <button
                key={i}
                type="button"
                className="hw-key"
                data-group={Math.floor((i % STEPS) / 4)}
                aria-pressed={on}
                aria-label={`${label} step ${i + 1}`}
                data-cella={`${d}${i}`}
                data-now={i === step && playingSlot === editing}
                onClick={() => !velMode && toggleDrum(d, i)}
                {...velProps(`${d}${i}`, on)}
              >
                <span className="hw-key-led" />
                {velBar(`${d}${i}`, on)}
              </button>
            ))}
          </div>
        ))}
        {/* i canali Sample: un sample tuo (I miei sample) sugli step accesi */}
        {used.map((c) => {
          const nome = project.samples?.[c]?.nome ?? smpLabel(c);
          return (
            <div key={c} className="hw-seq-row" data-row={c} data-riga>
              <div className="hw-seq-label">
                <button type="button" className="hw-seq-name hw-seq-name--sample" title={`${smpLabel(c)}: ${nome}. Clic: taglio, tono, cambia`} onClick={() => setSmpOpen(c)}>
                  {nome}
                </button>
                {soloButton(c, nome)}
              </div>
              {cols.map((i) => [!!pat.smp?.[c]?.[i], i] as const).map(([on, i]) => (
                <button
                  key={i}
                  type="button"
                  className="hw-key hw-key--sample"
                  data-group={Math.floor((i % STEPS) / 4)}
                  aria-pressed={on}
                  aria-label={`${nome} step ${i + 1}`}
                  data-cella={`${c}${i}`}
                  data-now={i === step && playingSlot === editing}
                  onClick={() => !velMode && toggleSample(c, i)}
                >
                  <span className="hw-key-led" />
                </button>
              ))}
            </div>
          );
        })}
        {smpOpen && (
          <SampleCanale
            ch={smpOpen}
            label={smpLabel(smpOpen)}
            slot={project.samples?.[smpOpen]}
            bpm={project.bpm}
            onAssign={(r) => assignSample(smpOpen, r)}
            onChange={(patch) => setSampleSlot(smpOpen, patch)}
            onRemove={() => removeSample(smpOpen)}
            onPreview={() => void engine().preview(smpOpen)}
            onClose={() => setSmpOpen(null)}
          />
        )}
        <div className="hw-seq-row" data-row="bass">
          <div className="hw-seq-label">
            <button type="button" className="hw-seq-name" onClick={() => openRoll("bass")}>
              Bass
            </button>
            {soloButton("bass", "Bass")}
          </div>
          {cols.map((i) => [pat.bass[i], i] as const).map(([n, i]) => (
            <span
              key={i}
              className="hw-key hw-key--note"
              data-group={Math.floor((i % STEPS) / 4)}
              data-on={n !== null}
              data-hold={n === null && holds.bass.has(i)}
              data-now={i === step && playingSlot === editing}
              title="Le note del basso si scrivono nel Roll: clic per aprirlo"
              onClick={() => !velMode && openRoll("bass")}
              {...velProps(`b${i}`, n !== null)}
            >
              {velBar(`b${i}`, n !== null)}
              {n !== null ? noteName(n).replace(/\d$/, "") : ""}
            </span>
          ))}
        </div>
        {LEADS.map((r) => (
          <div className="hw-seq-row" data-row={r} key={r}>
            <div className="hw-seq-label">
              <button
                type="button"
                className="hw-seq-name"
                onClick={() => {
                  setRoll(r);
                  chooseView("roll");
                }}
              >
                {LEAD_LABEL[r]}
              </button>
              {soloButton(r, LEAD_LABEL[r])}
            </div>
            {cols.map((i) => [pat[r][i], i] as const).map(([n, i]) => (
              <span
                key={i}
                className="hw-key hw-key--note hw-key--lead"
                data-group={Math.floor((i % STEPS) / 4)}
                data-on={n.length > 0}
                data-hold={n.length === 0 && holds[r].has(i)}
                data-now={i === step && playingSlot === editing}
                title={`${n.length ? `${n.map(noteName).join(" + ")} · ` : ""}la melodia si scrive nel Roll: clic per aprirlo`}
                onClick={() => !velMode && openRoll(r)}
                {...velProps(`${NOTE_PREFIX[r]}${i}`, n.length > 0)}
              >
                {velBar(`${NOTE_PREFIX[r]}${i}`, n.length > 0)}
                {/* più note insieme: la più bassa e quante ce ne sono in tutto */}
                {n.length ? `${noteName(n[0]).replace(/\d$/, "")}${n.length > 1 ? `+${n.length - 1}` : ""}` : ""}
              </span>
            ))}
          </div>
        ))}
        {/* gli accordi: uno per battito (4 step); si scrivono nella scheda Chord del Roll */}
        <div className="hw-seq-row" data-row="chords">
          <div className="hw-seq-label">
            <button type="button" className="hw-seq-name" onClick={() => openRoll("chords")}>
              Chord
            </button>
            {soloButton("chords", "Chord")}
          </div>
          {beatCols.map((b) => [pat.chords[b], b] as const).map(([c, b]) => (
            <span
              key={b}
              className="hw-key hw-key--note hw-key--chord"
              data-on={c.length > 0}
              data-now={Math.floor(step / 4) === b && playingSlot === editing}
              title="Gli accordi si scrivono nel Roll, scheda Chord: clic per aprirlo"
              onClick={() => !velMode && openRoll("chords")}
              {...velProps(`c${b}`, c.length > 0)}
            >
              {velBar(`c${b}`, c.length > 0)}
              {c.map(chordName).join(" + ")}
            </span>
          ))}
        </div>
        <div className="hw-seq-row hw-seq-numbers">
          {/* nella cella libera sotto le etichette: "+ Sample" (niente righe in più: il Beat resta tutto nello schermo) */}
          <span className="hw-seq-addcell">
            {free ? (
              <button type="button" className="hw-seq-add" onClick={() => setSmpOpen(free)} title="Un suono tuo (I miei sample) in una riga del Beat, con il suo canale nel Mixer">
                + Sample
              </button>
            ) : null}
            {missingSamples > 0 && (
              <span className="hw-seq-warn" role="status" title="Cancellato da I miei sample, o non raggiungibile: quel canale resta in silenzio">
                {missingSamples === 1 ? "1 mancante" : `${missingSamples} mancanti`}
              </span>
            )}
          </span>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} aria-hidden="true">
              {i + 1}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

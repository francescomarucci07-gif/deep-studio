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
  const what = isPlug ? "plugin" : isSend ? "send" : isVol ? "volume" : "filtro";
  const targetName = (t: MixTarget) => (t === "master" ? "Master" : isBus(t) ? `Bus ${project.buses[t].name}` : channelName(project, t));
  const hasPlugLane = (t: MixTarget) => Object.keys(project.plugAuto ?? {}).some((k) => k.startsWith(`${t}:`));
  const kindName = (k: SendKind) => (k === "rev" ? "Riverbero" : k === "dly" ? "Delay" : `→ Bus ${project.buses[k].name}`);
  // i send dei bus: solo quelli dei bus nel mixer (o con una corsia già scritta)
  const kinds = SEND_KINDS.filter((k) => !isBus(k) || project.buses[k].shown || project.sendAuto?.[sendKey(sendCh, k)]);
  const hasSendLane = (c: ChannelId) => SEND_KINDS.some((k) => project.sendAuto?.[sendKey(c, k)]);
  return (
    <section className="hw-panel hw-auto" data-panel="auto" aria-label="Automazione">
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
          <button type="button" className="hw-btn hw-btn--small" disabled={!lane} onClick={clearLane}>
            Cancella
          </button>
        </div>
      </div>
      <div className="hw-auto-scroll" ref={autoScroll}>
      <div className="hw-auto-grid" style={{ "--bars": project.song.length } as React.CSSProperties}>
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
            <div key={b} className="hw-auto-bar" data-now={songMode && playing && b === bar} data-point={v !== null}>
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
              <span className="hw-bar-num">{b + 1}</span>
              <span className="hw-value">{v === null ? "·" : autoLabel(v)}</span>
            </div>
          );
        })}
      </div>
      </div>
      <p className="hw-hint">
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

"use client";

// La libreria dei sample: registra o carica, ascolta prima di salvare, salva (bucket privato "samples" + tabella
// samples), poi ascolta, rinomina, elimina. Il browser converte tutto prima (lib/daw/samples.ts).
import { useEffect, useRef, useState } from "react";
import { mb, prepareSample, SAMPLE_MAX_BYTES, SAMPLE_MAX_COUNT, SAMPLE_MAX_SECONDS, type PreparedSample } from "@/lib/daw/samples";
import { createClient } from "@/lib/supabase/client";
import { recordInput, type InputRecording } from "@/lib/daw/audio-input";
import { Livello, SceltaIngresso, useIngresso } from "@/components/Ingresso";

export type SampleRow = { id: string; nome: string; durata: number | string; bytes: number; path: string; created_at: string };
type Nuovo = PreparedSample & { url: string; nome: string };
type Stato = "pronto" | "registro" | "preparo" | "salvo";

const secondi = (d: number | string) => `${Number(d).toFixed(1).replace(".", ",")} s`;

export function Libreria({ userId, initial }: { userId: string; initial: SampleRow[] }) {
  const [list, setList] = useState(initial);
  const [nuovo, setNuovo] = useState<Nuovo | null>(null);
  const [diritti, setDiritti] = useState(false);
  const [stato, setStato] = useState<Stato>("pronto");
  const [errore, setErrore] = useState("");
  const [rinomina, setRinomina] = useState<{ id: string; nome: string } | null>(null);
  const rec = useRef<InputRecording | null>(null);
  const ingresso = useIngresso();
  const [scheda, setScheda] = useState(false); // la scelta dell'ingresso apre il microfono: solo se la chiedi
  const conScheda = scheda || ingresso.device !== "";
  const stopTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const usati = list.reduce((a, s) => a + s.bytes, 0);
  const pieno = list.length >= SAMPLE_MAX_COUNT || usati >= SAMPLE_MAX_BYTES;

  useEffect(
    () => () => {
      if (stopTimer.current) clearTimeout(stopTimer.current);
      player.current?.pause();
      if (rec.current) {
        rec.current.recorder.onstop = null; // pagina chiusa: niente da preparare
        if (rec.current.recorder.state === "recording") rec.current.recorder.stop();
        rec.current.close();
      }
    },
    [],
  );

  const prepara = async (blob: Blob, nome: string) => {
    setStato("preparo");
    setErrore("");
    try {
      const p = await prepareSample(blob);
      setNuovo({ ...p, url: URL.createObjectURL(p.file), nome });
    } catch (e) {
      setErrore(e instanceof Error && e.message === "silenzio" ? "Non ho sentito niente: è tutto silenzio." : "Non riesco a leggere questo audio: prova un WAV o un MP3.");
    }
    setStato("pronto");
  };

  const registra = async () => {
    setErrore("");
    try {
      const input = await recordInput(ingresso.device, ingresso.channel);
      const r = input.recorder;
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        input.close();
        rec.current = null;
        if (stopTimer.current) clearTimeout(stopTimer.current);
        const quando = new Date().toLocaleString("it-IT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
        void prepara(new Blob(parts, { type: r.mimeType }), `Registrazione ${quando}`);
      };
      rec.current = input;
      r.start();
      setStato("registro");
      stopTimer.current = setTimeout(() => r.state === "recording" && r.stop(), (SAMPLE_MAX_SECONDS + 1) * 1000);
    } catch {
      setErrore("Non posso usare il microfono: controlla il permesso del browser, oppure carica un file.");
    }
  };

  const salva = async () => {
    if (!nuovo || !diritti) return;
    setStato("salvo");
    setErrore("");
    const db = createClient();
    const id = crypto.randomUUID();
    const path = `${userId}/${id}.${nuovo.ext}`;
    const up = await db.storage.from("samples").upload(path, nuovo.file, { contentType: "audio/mpeg" });
    if (up.error) {
      setErrore(`Non sono riuscito a salvarlo: ${up.error.message}`);
      setStato("pronto");
      return;
    }
    const nome = nuovo.nome.trim().slice(0, 60) || "Sample";
    const ins = await db.from("samples").insert({ id, nome, durata: Math.round(nuovo.durata * 1000) / 1000, bytes: nuovo.bytes, path }).select("id, nome, durata, bytes, path, created_at").single();
    if (ins.error) {
      await db.storage.from("samples").remove([path]); // niente file senza riga
      setErrore(ins.error.message);
      setStato("pronto");
      return;
    }
    URL.revokeObjectURL(nuovo.url);
    setList([ins.data as SampleRow, ...list]);
    setNuovo(null);
    setDiritti(false);
    setStato("pronto");
  };

  const ascolta = async (s: SampleRow) => {
    const { data, error } = await createClient().storage.from("samples").createSignedUrl(s.path, 60);
    if (error || !data) {
      setErrore("Non riesco ad aprirlo adesso: riprova.");
      return;
    }
    player.current?.pause();
    player.current = new Audio(data.signedUrl);
    void player.current.play().catch(() => undefined);
  };

  const elimina = async (s: SampleRow) => {
    if (!window.confirm(`Elimino "${s.nome}"? I progetti che lo usano torneranno in silenzio su quel canale.`)) return;
    const db = createClient();
    const del = await db.from("samples").delete().eq("id", s.id);
    if (del.error) {
      setErrore(del.error.message);
      return;
    }
    await db.storage.from("samples").remove([s.path]);
    setList(list.filter((x) => x.id !== s.id));
  };

  const salvaNome = async () => {
    if (!rinomina) return;
    const nome = rinomina.nome.trim().slice(0, 60);
    if (!nome) return;
    const { error } = await createClient().from("samples").update({ nome }).eq("id", rinomina.id);
    if (error) {
      setErrore(error.message);
      return;
    }
    setList(list.map((x) => (x.id === rinomina.id ? { ...x, nome } : x)));
    setRinomina(null);
  };

  return (
    <>
      <section className="ds-module ds-libreria" aria-labelledby="ds-nuovo-sample">
        <h2 id="ds-nuovo-sample" className="ds-module-title">
          Nuovo sample
        </h2>
        {pieno ? (
          <p className="ds-lead">Hai finito lo spazio per i sample: cancellane qualcuno per farne di nuovi.</p>
        ) : nuovo ? (
          <div className="ds-stack ds-sample-new">
            <audio controls src={nuovo.url} className="ds-sample-player" />
            <p className="ds-meta">
              {secondi(nuovo.durata)} · {mb(nuovo.bytes)} · ho tolto il silenzio all&apos;inizio e alla fine
            </p>
            <label className="ds-label" htmlFor="ds-sample-nome">
              Nome
            </label>
            <input id="ds-sample-nome" className="ds-rename-input" maxLength={60} value={nuovo.nome} onChange={(e) => setNuovo({ ...nuovo, nome: e.target.value })} />
            <label className="ds-audiomidi-check">
              <input type="checkbox" checked={diritti} onChange={(e) => setDiritti(e.target.checked)} /> Ho i diritti per usare questo suono (l&apos;ho
              fatto io, o ho il permesso di chi l&apos;ha fatto)
            </label>
            <div className="ds-row">
              <button type="button" className="ds-pad ds-pad--primary" disabled={!diritti || stato === "salvo"} onClick={() => void salva()}>
                {stato === "salvo" ? "Salvo…" : "Salva"}
              </button>
              <button
                type="button"
                className="ds-pad"
                onClick={() => {
                  URL.revokeObjectURL(nuovo.url);
                  setNuovo(null);
                }}
              >
                Rifai
              </button>
            </div>
          </div>
        ) : stato === "registro" ? (
          <>
            <Livello read={() => rec.current?.level() ?? null} />
            <div className="ds-row">
              <span className="ds-audiomidi-rec" aria-live="polite">
                ● Registro… (al massimo {SAMPLE_MAX_SECONDS / 60} minuti)
              </span>
              <button type="button" className="ds-pad ds-pad--primary" onClick={() => rec.current?.recorder.stop()}>
                ■ Basta così
              </button>
            </div>
          </>
        ) : stato === "preparo" ? (
          <p className="ds-lead" aria-live="polite">
            Preparo il sample…
          </p>
        ) : (
          <>
            <p className="ds-lead">
              Registra con il microfono o carica un file audio (WAV, MP3…). Lo converto in MP3 mono (128 kbps), al massimo {SAMPLE_MAX_SECONDS / 60} minuti: pesa circa 1 MB al minuto. Il salvataggio in WAV sarà del piano Pro.
            </p>
            {conScheda && <SceltaIngresso ingresso={ingresso} on={!nuovo} />}
            <div className="ds-row">
              <button type="button" className="ds-pad ds-pad--primary" onClick={() => void registra()}>
                ● Registra
              </button>
              {!conScheda && (
                <button type="button" className="ds-pad" onClick={() => setScheda(true)}>
                  🎚 Scheda audio
                </button>
              )}
              <label className="ds-pad ds-audiomidi-file">
                Carica un file
                <input
                  type="file"
                  accept="audio/*"
                  className="hw-visually-hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f) void prepara(f, f.name.replace(/\.[^.]+$/, "").slice(0, 60));
                  }}
                />
              </label>
            </div>
          </>
        )}
        {errore && (
          <p className="ds-message" data-tone="error" role="alert">
            {errore}
          </p>
        )}
      </section>

      <section className="ds-module ds-libreria" aria-labelledby="ds-lista-sample">
        <div className="ds-row ds-row--between">
          <h2 id="ds-lista-sample" className="ds-module-title">
            I tuoi sample
          </h2>
          <span className="ds-meta">
            {list.length}/{SAMPLE_MAX_COUNT} · {mb(usati)} di {mb(SAMPLE_MAX_BYTES)}
          </span>
        </div>
        {list.length === 0 ? (
          <p className="ds-lead">Ancora nessun sample. Registra una voce, un colpo di mani, un suono che ti piace.</p>
        ) : (
          <ul className="ds-list">
            {list.map((s) => (
              <li key={s.id}>
                <div>
                  {rinomina?.id === s.id ? (
                    <input
                      className="ds-rename-input"
                      aria-label="Nuovo nome"
                      maxLength={60}
                      autoFocus
                      value={rinomina.nome}
                      onChange={(e) => setRinomina({ id: s.id, nome: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void salvaNome();
                        if (e.key === "Escape") setRinomina(null);
                      }}
                    />
                  ) : (
                    <strong>{s.nome}</strong>
                  )}
                  <div className="ds-meta">
                    {secondi(s.durata)} · {mb(s.bytes)}
                  </div>
                </div>
                <div className="ds-row">
                  <button type="button" className="ds-pad" onClick={() => void ascolta(s)}>
                    ▶ Ascolta
                  </button>
                  {rinomina?.id === s.id ? (
                    <button type="button" className="ds-pad" onClick={() => void salvaNome()}>
                      Salva nome
                    </button>
                  ) : (
                    <button type="button" className="ds-pad" onClick={() => setRinomina({ id: s.id, nome: s.nome })}>
                      Rinomina
                    </button>
                  )}
                  <button type="button" className="ds-pad ds-pad--danger" onClick={() => void elimina(s)}>
                    Elimina
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

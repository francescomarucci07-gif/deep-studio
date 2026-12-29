import { notFound } from "next/navigation";
import { normalize, starterProject } from "@/lib/daw/project";
import user from "@/tests/e2e/progetto-utente.json";
import { TEMPLATES, isTemplate } from "@/lib/daw/templates";
import { Player } from "../ascolta/[codice]/Player";
import { EsercizioView } from "../esercizio/[codice]/EsercizioView";
import { Libreria } from "../studio/sample/Libreria";
import { CancellaAccount } from "../studio/CancellaAccount";
import { StudioHome } from "../studio/StudioHome";
import { NewAnalysisForm } from "../studio/nuova/NewAnalysisForm";
import { JobStatus } from "../studio/analisi/[jobId]/JobStatus";
import { AnalysisCoach } from "../studio/analisi/[jobId]/AnalysisCoach";
import { AnalysisResults, type Analysis } from "@/components/AnalysisResults";
import { SegnalazioniView } from "../studio/segnalazioni/SegnalazioniView";
import { ConsumiView } from "../studio/consumi/ConsumiView";
import { ProjectActions } from "../studio/ProjectActions";
import { ConsegneView } from "../studio/esercizi/[codice]/ConsegneView";
import { Daw } from "../studio/crea/[id]/Daw";

// La pagina dei test nel browser (Playwright, tests/e2e): lo studio senza login né database, con un progetto scelto
// da ?p=. Esiste solo quando i test la accendono con DS_PROVA=1; sul sito vero risponde "pagina non trovata".
export const dynamic = "force-dynamic";

export default async function ProvaStudio({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  if (process.env.DS_PROVA !== "1") notFound();
  const { p = "starter" } = await searchParams;
  const starter = starterProject();
  const lead = Array.from({ length: 16 }, () => [] as number[]);
  lead[0] = [72];
  const lead2 = Array.from({ length: 16 }, () => [] as number[]);
  lead2[8] = [79];
  const hits = (...at: number[]) => Array.from({ length: 16 }, (_, i) => at.includes(i));
  const data =
    p === "empty"
      ? normalize({ version: 2, bpm: 120, swing: 0 })
      : p === "user"
        ? normalize(user)
        : p === "export"
          ? normalize({ ...starter, bpm: 120, swing: 0, patterns: { ...starter.patterns, A: { ...starter.patterns.A, drums: { ...starter.patterns.A.drums, tom: hits(12, 14), shaker: hits(1, 3, 5, 7) }, lead, lead2, len: { "l0:72": 4 }, vel: { hat2: 0.4 } } } })
          : p === "pesto"
            ? // un mix sbagliato apposta (per il parere in tempo reale): basso lungo e forte sulle stesse note del kick,
              // sidechain spento, tutto al massimo, hat fitti e accordi scuri
              normalize({
                ...starter,
                sidechain: false,
                bassSound: { wave: "sub", cutoff: 400, length: "lunga" },
                patterns: {
                  ...starter.patterns,
                  A: {
                    ...starter.patterns.A,
                    drums: { ...starter.patterns.A.drums, hat: hits(...Array.from({ length: 16 }, (_, i) => i)) },
                    bass: Array.from({ length: 16 }, (_, i) => (i % 4 === 0 ? 33 : null)),
                  },
                },
                mixer: Object.fromEntries(Object.entries(starter.mixer).map(([k, c]) => [k, { ...c, volume: 1 }])),
              })
            : p === "send"
              ? // solo il lead suona, ma la sua uscita è un bus muto: si sente solo se il send verso bus3 funziona
                normalize({
                  ...starter,
                  bpm: 120,
                  patterns: { ...starter.patterns, A: { ...starter.patterns.A, lead } },
                  fx: { ...starter.fx, lead: { filter: 0, reverb: 0, delay: 0 } }, // niente riverbero e delay: vanno dritti al master
                  mixer: Object.fromEntries(
                    Object.entries(starter.mixer).map(([k, c]) => [k, k === "lead" ? { ...c, out: "bus2", sends: { bus3: 1 } } : { ...c, muted: true }]),
                  ),
                  buses: { ...starter.buses, bus2: { ...starter.buses.bus2, name: "Muto", muted: true, shown: true }, bus3: { ...starter.buses.bus3, name: "Rev", shown: true } },
                })
              : starter;
  // le azioni sui progetti della pagina Il tuo studio
  // la sezione "Il tuo account" in fondo a Il tuo studio (account.spec.ts)
  // Il tuo studio con dati finti scomodi: titoli lunghi, admin, esercizi, mix in ogni stato
  if (p === "studio") {
    const t = "2026-12-20T10:00:00Z";
    const job = (id: string, status: string) => [{ id, status, created_at: t }];
    return (
      <StudioHome
        user={{ id: "00000000-0000-0000-0000-0000000000aa", email: "produttrice.con.un.indirizzo.lungo@esempio-molto-lungo.it" }}
        admin
        projects={[
          { id: "p1", title: "Groove della domenica sera con il basso che pompa e gli accordi lunghi", bpm: 122, updated_at: t },
          { id: "p2", title: "Esercizio · La bassline", bpm: 124, updated_at: t },
          { id: "p3", title: "Deep", bpm: 118.5, updated_at: t },
        ]}
        esercizi={[{ id: "e1", codice: "esercizio1234567890abcd", title: "La bassline in quattro battute, con il sidechain", copie: 12, project_id: "p2", updated_at: t }]}
        consegne={new Map([["e1", 3]])}
        tracks={[
          { id: "t1", title: "Notturno (mix 3, master provvisorio)", subgenre: "deep", track_versions: [{ id: "v1", version_no: 3, stage: "mix_a_meta", jobs: job("j1", "pronta") }] },
          { id: "t2", title: "Prova", subgenre: "tech", track_versions: [{ id: "v2", version_no: 1, stage: "idea_grezza", jobs: job("j2", "separazione_stem") }] },
          { id: "t3", title: "Errore", subgenre: "progressive", track_versions: [{ id: "v3", version_no: 1, stage: "finita", jobs: job("j3", "errore") }] },
        ]}
        error={null}
      />
    );
  }
  // le pagine degli admin con dati finti scomodi (messaggi lunghi, link senza spazi, tante persone e giorni)
  if (p === "segnalazioni") {
    const me = "00000000-0000-0000-0000-0000000000aa";
    const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
    const r = (id: string, owner: string, message: string, view: string | null, risolta: boolean) => ({
      id, owner_id: owner, project_id: null, message, view, info: { browser: ua, schermo: "390×844" },
      created_at: "2026-12-20T10:00:00Z", risolta_at: risolta ? "2026-12-21T10:00:00Z" : null,
    });
    return (
      <SegnalazioniView
        me={me}
        rows={[
          r("s1", "u1", "Quando scorro il mixer col dito il volume del basso salta in alto e non capisco perché succede, poi provo a riportarlo giù ma il fader non si prende bene e alla fine rinuncio. Succede anche con gli accordi.", "mixer", false),
          r("s2", "u2", "https://deep-studio-azure.vercel.app/studio/crea/00000000-0000-0000-0000-000000000002?vista=auto&battuta=12", "auto", false),
          r("s3", me, "Prima riga\nSeconda riga\n\nTerza dopo una vuota", null, false),
          r("s4", "u1", "non trovo il bus", "mixer", true),
        ]}
      />
    );
  }
  if (p === "consumi") {
    const righe = Array.from({ length: 24 }, (_, i) => ({
      giorno: `2026-12-${String(28 - Math.floor(i / 3)).padStart(2, "0")}`,
      persona: (i % 3) + 1,
      e_tu: i % 3 === 0,
      risposte: 3 + i,
      tokens_in: 120000 + i * 9000,
      tokens_out: 9000 + i * 300,
      costo_usd: (0.04 + i * 0.013).toFixed(4),
    }));
    return <ConsumiView data={righe} giorni={30} error={null} />;
  }
  // il percorso FL Studio: il modulo di caricamento, un job finito (con stem e voce) e uno in errore
  if (p === "nuova")
    return (
      <section className="ds-module">
        <h1 className="ds-module-title">Nuova analisi</h1>
        <NewAnalysisForm
          tracks={[
            { id: "t1", title: "Notturno (mix 3, master provvisorio, versione per il club)", subgenre: "deep" },
            { id: "t2", title: "Prova", subgenre: "tech" },
          ]}
        />
      </section>
    );
  if (p === "analisi" || p === "analisi-errore") {
    const errore = p === "analisi-errore";
    const vocal = { pitch: { voiced_share: 0.62, f0_median_hz: 220, median_abs_cents: 18, share_off_25_cents: 0.31, mean_offset_cents: -6 }, sibilance_db: -11.5, low_mud_db: -19, crest_factor_db: 14 };
    const analisi: Analysis = {
      loudness: { integrated_lufs: -7.4, true_peak_dbtp: 0.3, lra_lu: 4.2, clipped_samples: 1834 },
      tonal_balance: { bands_db: { sub: -14, low: -9.5, low_mid: -15, mid: -18, high_mid: -24, high: -31 } },
      dynamics: { crest_factor_db: 7.1 },
      stereo: { correlation: 0.42, mono_fold_loss_above_120hz_db: 2.8, side_ratio_by_band: { low: 0.31 } },
      sections: [
        { start_s: 0, end_s: 31.4, bars: 16, label_guess: "intro", energy: 0.35 },
        { start_s: 31.4, end_s: 62.8, bars: 16, label_guess: "build", energy: 0.6 },
        { start_s: 62.8, end_s: 125.6, bars: 32, label_guess: "drop", energy: 0.95 },
        { start_s: 125.6, end_s: 141.3, bars: 8, label_guess: "break", energy: 0.4 },
        { start_s: 141.3, end_s: 204.1, bars: 32, label_guess: "drop", energy: 0.97 },
        { start_s: 204.1, end_s: 235.5, bars: 16, label_guess: "outro", energy: 0.3 },
      ],
      stems: {
        provided: true,
        items: {
          "01 Kick.wav": { file: "01 Kick.wav", role: "kick", rel_to_mix_lu: -3.1 },
          "02 Sub Bass Reese con distorsione.wav": { file: "02 Sub Bass Reese con distorsione.wav", role: "bass", rel_to_mix_lu: -4.4 },
          "03 Chords.wav": { file: "03 Chords.wav", role: "chords", rel_to_mix_lu: -9.8 },
          "04 Lead Vocals.wav": { file: "04 Lead Vocals.wav", role: "vox", rel_to_mix_lu: -6.2, vocal },
          "05 Backing Vocals.wav": { file: "05 Backing Vocals.wav", role: "backing_vox", rel_to_mix_lu: -14.5, vocal },
        },
      },
      clashes: [{ type: "kick_bass", severity: 0.7, bass_vs_kick_on_hits_db: -1.2, sidechain_depth_db: 1.5 }],
      tempo_bpm: 124,
      reference: { name: "Riferimento club 2026.wav", lufs_diff: 1.4, bands_diff_db: { sub: 2.1, low: 3.4, low_mid: 1.2, mid: -0.5, high_mid: -2.2, high: -3.8 } },
      checks: [
        { category: "loudness", check: "true_peak", detail: "Il true peak è +0,3 dBTP: sopra 0 il convertitore distorce. Abbassa il ceiling del limiter a -1 dBTP." },
        { category: "clash di frequenze", check: "kick_bass", detail: "Basso e kick si pestano sui colpi: il basso scende solo di 1,5 dB quando entra il kick." },
        { category: "voce", check: "sibilanti", detail: "Le S della voce sono forti (-11,5 dB nella banda 5–10 kHz)." },
      ],
    };
    return (
      <div className="ds-stack">
        <section className="ds-module">
          <h1 className="ds-module-title">Notturno (mix 3, master provvisorio) · v3 · Deep house · Mix a metà</h1>
          <JobStatus initial={{ id: "j1", status: errore ? "errore" : "pronta", error_message: errore ? "Il file Mix.wav non si apre: è un WAV a 32 bit float compresso che l'analisi non legge." : null }} hasStems />
        </section>
        {!errore && (
          <AnalysisCoach
            versionId="v1"
            hasPrevious
            hasVocals
            initial={[
              { role: "user", content: "Cosa sistemo per primo?" },
              { role: "assistant", content: "Per primo il **true peak**: sei a +0,3 dBTP. In FL apri Fruity Limiter sul master e porta il Ceiling a -1 dB.\n\nPoi kick e basso: il sidechain scende solo di 1,5 dB, prova 4–6 dB." },
            ]}
          />
        )}
        {!errore && <AnalysisResults data={analisi} />}
      </div>
    );
  }
  if (p === "account")
    return (
      <div className="ds-stack">
        <CancellaAccount userId="00000000-0000-0000-0000-0000000000aa" />
      </div>
    );
  if (p === "progetti") return <ProjectActions id="00000000-0000-0000-0000-000000000002" title="Groove di prova" />;
  // un progetto modello (?p=modello-deep, modello-tech…)
  const modello = p.startsWith("modello-") ? p.slice(8) : null;
  if (modello && isTemplate(modello))
    return <Daw id="prova" initialTitle={TEMPLATES[modello].label} initialProject={TEMPLATES[modello].make()} coachMessages={[]} tourDone />;
  // il lettore del link di ascolto (/ascolta/<codice>) con la traccia di prova, senza database
  if (p === "ascolta")
    return <Player codice="codicediprova12345678" title="Prova ascolto" project={normalize({ ...starter, bpm: 140 })} updatedAt="2026-11-20T10:00:00Z" />;
  // la libreria I miei sample, con un sample già salvato
  if (p === "sample")
    return (
      <div className="ds-stack">
        <Libreria
          userId="00000000-0000-0000-0000-0000000000aa"
          initial={[{ id: "s1", nome: "Clap mio", durata: 0.4, bytes: 35324, path: "00000000-0000-0000-0000-0000000000aa/s1.wav", created_at: "2026-12-01T10:00:00Z" }]}
        />
      </div>
    );
  // la pagina di un esercizio (/esercizio/<codice>), da fuori (senza login) o da dentro
  if (p === "esercizio" || p === "esercizio-loggato" || p === "esercizio-copiato")
    return (
      <EsercizioView
        codice="codicediprova12345678"
        row={{ title: "Bassline in levare", consegna: "Scrivi una bassline in levare nel pattern A.\nPoi mettila nella canzone.", data: starter, copie: 2, updated_at: "2026-11-26T10:00:00Z" }}
        loggato={p !== "esercizio"}
        miaCopia={p === "esercizio-copiato" ? "00000000-0000-0000-0000-000000000003" : null}
        errore={false}
      />
    );
  // la pagina delle consegne di un esercizio (/studio/esercizi/<codice>), dalla parte dell'insegnante
  if (p === "consegne")
    return (
      <ConsegneView
        esercizio="Bassline in levare"
        esercizioCodice="codicediprova12345678"
        consegne={[
          { id: "c1", codice: "consegnaluca1234567890", nome: "Luca", messaggio: "La bassline è nel pattern A.", data: starter, created_at: "2026-12-09T10:00:00Z", updated_at: "2026-12-09T10:00:00Z" },
          { id: "c2", codice: "consegnasara1234567890", nome: "Sara", messaggio: "", data: starter, created_at: "2026-12-08T10:00:00Z", updated_at: "2026-12-08T10:00:00Z" },
        ]}
      />
    );
  // un progetto con un canale Sample (smp1 sugli step 1 e 9); "ascolta-sample" = il lettore del suo link, con la copia pubblica
  // sample-mp3: lo stesso progetto con il sample salvato in MP3 (ADR-0003)
  const SMP = `00000000-0000-0000-0000-0000000000aa/11111111-1111-1111-1111-111111111111.${p === "sample-mp3" ? "mp3" : "wav"}`;
  const conSample = normalize({
    ...starter,
    samples: { smp1: { id: "s1", path: SMP, nome: "Vox chop", durata: 1.5, start: 0, end: 0, pitch: 0, ...(p === "ascolta-sample" ? { pub: "codicediprova12345678/smp1.wav" } : {}) } },
    patterns: { ...starter.patterns, A: { ...starter.patterns.A, smp: { smp1: hits(0, 8) } } },
    // nel link e nel suo lettore anche una clip audio nella Song (la stessa registrazione due volte = una copia sola)
    ...(p === "sample-link" || p === "ascolta-sample"
      ? {
          clips: [0, 2].map((bar, i) => ({
            id: `c${i}`,
            track: "aud1",
            bar,
            sample: "s9",
            path: "00000000-0000-0000-0000-0000000000aa/99999999-9999-9999-9999-999999999999.mp3",
            nome: "Strofa",
            durata: 1,
            start: 0,
            end: 0,
            gain: 1,
            ...(p === "ascolta-sample" ? { pub: "codicediprova12345678/clip-c0.mp3" } : {}),
          })),
        }
      : {}),
  });
  if (p === "ascolta-sample") return <Player codice="codicediprova12345678" title="Prova sample" project={conSample} updatedAt="2026-12-02T10:00:00Z" />;
  // il progetto di uno studente copiato da un esercizio: la consegna è dentro
  const studente = p === "studente" ? normalize({ ...starter, esercizio: { titolo: "Bassline in levare", consegna: "Scrivi una bassline in levare nel pattern A." } }) : null;
  return (
    <Daw
      id={p === "segnala" ? "00000000-0000-0000-0000-000000000001" : "prova"}
      initialTitle={p === "export" ? "Prova export" : "Prova"}
      initialProject={studente ?? (p === "sample-link" || p === "sample-mp3" ? conSample : data)}
      coachMessages={[]}
      tourDone={p !== "tour"}
      userId="00000000-0000-0000-0000-0000000000aa"
      esercizioId={studente ? "00000000-0000-0000-0000-0000000000e1" : null}
    />
  );
}

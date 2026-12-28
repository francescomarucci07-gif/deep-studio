import { notFound } from "next/navigation";
import { normalize, starterProject } from "@/lib/daw/project";
import user from "@/tests/e2e/progetto-utente.json";
import { TEMPLATES, isTemplate } from "@/lib/daw/templates";
import { Player } from "../ascolta/[codice]/Player";
import { EsercizioView } from "../esercizio/[codice]/EsercizioView";
import { Libreria } from "../studio/sample/Libreria";
import { CancellaAccount } from "../studio/CancellaAccount";
import { StudioHome } from "../studio/StudioHome";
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

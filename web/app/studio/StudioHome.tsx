// Il disegno della pagina Il tuo studio: riceve i dati già letti (page.tsx li legge dal database con il login; la pagina
// di prova /prova-studio?p=studio gli passa dati finti, così si controlla anche senza account).
import Link from "next/link";
import { TEMPLATES, TEMPLATE_IDS } from "@/lib/daw/templates";
import { CancellaAccount } from "./CancellaAccount";
import { CopiaLink } from "./CopiaLink";
import { ProjectActions } from "./ProjectActions";
import { JOB_STEPS } from "@/lib/jobs";
import { STAGES, SUBGENRES, labelOf } from "@/lib/options";

type Job = { id: string; status: string; created_at: string };
type Version = { id: string; version_no: number; stage: string; jobs: Job[] };
export type Track = { id: string; title: string; subgenre: string; track_versions: Version[] };
export type Project = { id: string; title: string; bpm: number; updated_at: string };
export type Esercizio = { id: string; codice: string; title: string; copie: number; project_id: string; updated_at: string };

function statusLabel(status: string) {
  if (status === "errore") return "Errore";
  return JOB_STEPS.find((s) => s.status === status)?.label ?? status;
}

export function StudioHome({
  user,
  admin,
  projects,
  esercizi,
  consegne,
  tracks,
  error,
}: {
  user: { id: string; email?: string } | null;
  admin: boolean;
  projects: Project[];
  esercizi: Esercizio[];
  consegne: Map<string, number>;
  tracks: Track[];
  error: { message: string } | null;
}) {
  return (
    <div className="ds-stack">
      <div className="ds-row ds-row--between">
        <div>
          <h1 className="ds-heading">Il tuo studio</h1>
          <p className="ds-lead">{user?.email}</p>
        </div>
        <div className="ds-row">
          <a href="#nuovo" className="ds-pad ds-pad--primary">
            Nuovo progetto
          </a>
          <Link href="/studio/sample" className="ds-pad">
            I miei sample
          </Link>
          {admin && (
            <Link href="/studio/segnalazioni" className="ds-pad">
              Segnalazioni
            </Link>
          )}
          {admin && (
            <Link href="/studio/consumi" className="ds-pad">
              Consumi
            </Link>
          )}
          <form action="/auth/esci" method="post">
            <button type="submit" className="ds-pad">
              Esci
            </button>
          </form>
        </div>
      </div>

      <section className="ds-module" id="nuovo">
        <h2 className="ds-module-title">Nuovo progetto</h2>
        <p className="ds-lead">Scegli da dove partire: ogni modello è già pronto da ascoltare, con groove, break e una piccola canzone.</p>
        <form action="/studio/crea/nuovo" method="post" className="ds-templates">
          {TEMPLATE_IDS.map((t) => (
            <button key={t} type="submit" name="modello" value={t} className="ds-template">
              <strong>{TEMPLATES[t].label}</strong>
              <span>{TEMPLATES[t].hint}</span>
            </button>
          ))}
        </form>
      </section>

      <section className="ds-module">
        <h2 className="ds-module-title">Progetti</h2>
        {projects.length === 0 ? (
          <p className="ds-lead">
            Crea il primo groove: batteria, bassline e un coach che ti segue mentre produci. Scegli un modello qui sopra.
          </p>
        ) : (
          <ul className="ds-list ds-studio-list">
            {projects.map((p) => (
              <li key={p.id}>
                <div>
                  <strong>{p.title}</strong>
                  <div className="ds-meta">
                    {Number(p.bpm).toLocaleString("it-IT")} BPM · {new Date(p.updated_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                  </div>
                </div>
                <div className="ds-row">
                  <Link href={`/studio/crea/${p.id}`} className="ds-pad ds-pad--small">
                    Apri
                  </Link>
                  <ProjectActions id={p.id} title={p.title} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {esercizi.length > 0 && (
        <section className="ds-module" aria-labelledby="ds-miei-esercizi">
          <h2 id="ds-miei-esercizi" className="ds-module-title">
            I miei esercizi
          </h2>
          <ul className="ds-list ds-studio-list">
            {esercizi.map((e) => (
              <li key={e.codice}>
                <div>
                  <strong>{e.title}</strong>
                  <div className="ds-meta">
                    {e.copie === 1 ? "1 copia" : `${e.copie} copie`} ·{" "}
                    {(consegne.get(e.id) ?? 0) === 1 ? "1 consegna" : `${consegne.get(e.id) ?? 0} consegne`} · aggiornato il{" "}
                    {new Date(e.updated_at).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}
                  </div>
                </div>
                <div className="ds-row">
                  <CopiaLink path={`/esercizio/${e.codice}`} />
                  <Link href={`/studio/esercizi/${e.codice}`} className="ds-pad ds-pad--small">
                    Consegne
                  </Link>
                  <Link href={`/studio/crea/${e.project_id}`} className="ds-pad ds-pad--small">
                    Apri il progetto
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <p className="ds-meta">Per cambiare la consegna o rifare la fotografia: apri il progetto, poi ⤓ Export → Esercizio.</p>
        </section>
      )}

      <section className="ds-module">
        <div className="ds-row ds-row--between">
          <h2 className="ds-module-title">Mix da FL Studio</h2>
          <Link href="/studio/nuova" className="ds-pad ds-pad--small">
            Analizza un mix
          </Link>
        </div>
        {error && (
          <p className="ds-message" data-tone="error">
            Non riesco a leggere le tracce: {error.message}
          </p>
        )}
        {!error && tracks.length === 0 && (
          <p className="ds-lead">Hai un mix fatto in FL Studio? Caricalo con “Analizza un mix”: lo misuro e il coach ti dice cosa sistemare.</p>
        )}
        {tracks.length > 0 && (
          <ul className="ds-list ds-studio-list">
            {tracks.map((t) => {
              const v = [...t.track_versions].sort((a, b) => b.version_no - a.version_no)[0];
              const job = v ? [...v.jobs].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] : undefined;
              return (
                <li key={t.id}>
                  <div>
                    <strong>{t.title}</strong>
                    <div className="ds-meta">
                      {labelOf(SUBGENRES, t.subgenre)}
                      {v && ` · v${v.version_no} · ${labelOf(STAGES, v.stage)}`}
                    </div>
                  </div>
                  {job && (
                    <Link href={`/studio/analisi/${job.id}`} className="ds-pad ds-pad--small">
                      {statusLabel(job.status)}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {user && <CancellaAccount userId={user.id} />}
    </div>
  );
}

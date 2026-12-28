import { SupabaseMissing } from "@/components/SupabaseMissing";
import { StudioHome, type Esercizio, type Project, type Track } from "./StudioHome";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// Sempre al momento della richiesta: dipende da chi ha fatto il login.
export const dynamic = "force-dynamic";

export const metadata = { title: "Studio · Deep Studio" };

export default async function Studio() {
  if (!hasSupabase()) return <SupabaseMissing />;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // La RLS restituisce solo le righe dell'utente loggato: nessun filtro owner_id qui.
  const [{ data, error }, { data: projectRows }, { data: esercizioRows }, { data: consegneRows }] = await Promise.all([
    supabase
      .from("tracks")
      .select("id, title, subgenre, track_versions(id, version_no, stage, jobs(id, status, created_at))")
      .order("created_at", { ascending: false }),
    supabase.from("projects").select("id, title, bpm, updated_at").order("updated_at", { ascending: false }),
    // gli esercizi che ho creato (RLS: solo i miei), per ritrovarli senza aprire ogni progetto
    supabase.from("esercizi").select("id, codice, title, copie, project_id, updated_at").order("updated_at", { ascending: false }),
    // quante consegne hanno i miei esercizi (migrazione 0016: solo il numero, le fotografie si leggono nella pagina)
    supabase.rpc("consegne_conteggio"),
  ]);
  // la tabella admins risponde solo per sé stessi (RLS): c'è una riga = sei admin, vedi il link alle segnalazioni
  const { data: admin } = user ? await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle() : { data: null };
  const tracks = (data ?? []) as Track[];
  const projects = (projectRows ?? []) as Project[];
  const esercizi = (esercizioRows ?? []) as Esercizio[];
  const consegne = new Map(((consegneRows ?? []) as { esercizio_id: string; consegne: number }[]).map((r) => [r.esercizio_id, r.consegne]));

  return (
    <StudioHome user={user} admin={!!admin} projects={projects} esercizi={esercizi} consegne={consegne} tracks={tracks} error={error} />
  );
}

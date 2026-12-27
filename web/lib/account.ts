// "Cancella il mio account" (Il tuo studio, CancellaAccount.tsx; docs/ADR-0006-cancella-account.md).
// I file non se ne vanno con le righe del database: li tolgo prima, con i permessi che l'utente ha già (le policy di storage
// in 0001, 0013, 0014, 0018), poi cancello l'account con cancella_account() (migrazione 0019): il resto va via in cascade.
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanProjectFiles } from "@/lib/daw/share-samples";

// tutti i file sotto una cartella, anche nelle sottocartelle (in audio: <utente>/<traccia>/<versione>/<file>)
async function filesUnder(db: SupabaseClient, bucket: string, folder: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error) throw new Error(`Non riesco a leggere i file (${bucket}): ${error.message}`);
    for (const f of data ?? []) {
      const path = `${folder}/${f.name}`;
      // le cartelle tornano senza id
      if (f.id) out.push(path);
      else out.push(...(await filesUnder(db, bucket, path)));
    }
    if (!data || data.length < 1000) return out;
  }
}

export async function removeFolder(db: SupabaseClient, bucket: string, folder: string) {
  const files = await filesUnder(db, bucket, folder);
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await db.storage.from(bucket).remove(files.slice(i, i + 100));
    if (error) throw new Error(`Non riesco a cancellare i file (${bucket}): ${error.message}`);
  }
  return files.length;
}

export async function deleteAccount(db: SupabaseClient, userId: string, step: (testo: string) => void = () => {}) {
  step("Tolgo le copie dei link, degli esercizi e delle consegne…");
  const { data: projects, error } = await db.from("projects").select("id");
  if (error) throw new Error(`Non riesco a leggere i progetti: ${error.message}`);
  for (const p of (projects ?? []) as { id: string }[]) await cleanProjectFiles(db, p.id);
  step("Cancello i sample e le registrazioni…");
  await removeFolder(db, "samples", userId);
  step("Cancello i mix caricati…");
  await removeFolder(db, "audio", userId);
  step("Cancello l'account…");
  const { error: rpcError } = await db.rpc("cancella_account");
  if (rpcError) throw new Error(`Non riesco a cancellare l'account: ${rpcError.message}`);
  // la sessione non vale più: tolgo anche il cookie
  await db.auth.signOut().catch(() => {});
}

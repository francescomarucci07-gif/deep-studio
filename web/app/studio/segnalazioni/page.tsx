import { notFound } from "next/navigation";
import { SupabaseMissing } from "@/components/SupabaseMissing";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { SegnalazioniView, type Row } from "./SegnalazioniView";

// Le segnalazioni dallo studio, per chi gestisce il prodotto (tabella admins, migrazione 0008). Chi non è admin riceve
// "pagina non trovata"; in ogni caso il database gli darebbe solo le sue (RLS).
export const dynamic = "force-dynamic";
export const metadata = { title: "Segnalazioni · Deep Studio" };

export default async function Segnalazioni() {
  if (!hasSupabase()) return <SupabaseMissing />;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: admin } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!admin) notFound();

  const { data } = await supabase
    .from("segnalazioni")
    .select("id, owner_id, project_id, message, view, info, created_at, risolta_at")
    .order("created_at", { ascending: false })
    .limit(300);
  return <SegnalazioniView rows={(data ?? []) as Row[]} me={user.id} />;
}

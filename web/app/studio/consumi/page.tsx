import { notFound } from "next/navigation";
import { SupabaseMissing } from "@/components/SupabaseMissing";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { ConsumiView, PERIODI, type Row } from "./ConsumiView";

// I consumi del coach, per chi gestisce il prodotto: risposte, token e costo per giorno e per persona. I numeri vengono
// dalla funzione consumi_coach del database (migrazione 0010), che dà solo totali (mai il testo dei messaggi) e solo agli
// admin. Il costo è quello salvato a ogni risposta (lib/coach/pricing.ts), in dollari come lo fattura Anthropic.
export const dynamic = "force-dynamic";
export const metadata = { title: "Consumi del coach · Deep Studio" };

export default async function Consumi({ searchParams }: { searchParams: Promise<{ giorni?: string }> }) {
  if (!hasSupabase()) return <SupabaseMissing />;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) notFound();
  const { data: admin } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!admin) notFound();

  const g = Number((await searchParams).giorni);
  const giorni = (PERIODI as readonly number[]).includes(g) ? g : 30;
  const { data, error } = await supabase.rpc("consumi_coach", { p_giorni: giorni });
  return <ConsumiView data={(data ?? []) as Row[]} giorni={giorni} error={error} />;
}

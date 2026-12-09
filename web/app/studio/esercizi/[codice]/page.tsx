import Link from "next/link";
import { notFound } from "next/navigation";
import { SupabaseMissing } from "@/components/SupabaseMissing";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { ConsegneView, type ConsegnaInsegnante } from "./ConsegneView";

// Le consegne di un mio esercizio (migrazione 0016): le fotografie che gli studenti hanno scelto di mandarmi. L'esercizio
// si legge con la RLS (solo i miei), le consegne con consegne_esercizio(id), che controlla di nuovo che sia mio.
export const dynamic = "force-dynamic";
export const metadata = { title: "Consegne · Deep Studio", robots: { index: false } };

export default async function Consegne({ params, searchParams }: { params: Promise<{ codice: string }>; searchParams: Promise<{ c?: string }> }) {
  if (!hasSupabase()) return <SupabaseMissing />;
  const { codice } = await params;
  const { c } = await searchParams;
  const supabase = await createClient();
  const { data: es } = await supabase.from("esercizi").select("id, title, project_id").eq("codice", codice).maybeSingle();
  if (!es) notFound(); // non esiste, oppure è di un altro insegnante
  const { data } = await supabase.rpc("consegne_esercizio", { p_esercizio: es.id });
  const consegne = (data ?? []) as ConsegnaInsegnante[];
  if (!consegne.length)
    return (
      <div className="ds-stack">
        <h1 className="ds-heading">Consegne · {es.title}</h1>
        <p className="ds-lead">
          Ancora nessuna consegna. Gli studenti che hanno copiato l&apos;esercizio la mandano dalla scheda dell&apos;esercizio nel loro studio,
          con &quot;Manda all&apos;insegnante&quot;.
        </p>
        <Link href="/studio" className="ds-pad">
          Torna al tuo studio
        </Link>
      </div>
    );
  return <ConsegneView esercizio={es.title} esercizioCodice={codice} consegne={consegne} scelta={c} />;
}

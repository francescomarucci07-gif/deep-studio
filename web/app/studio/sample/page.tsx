import Link from "next/link";
import { SupabaseMissing } from "@/components/SupabaseMissing";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { Libreria, type SampleRow } from "./Libreria";

// I miei sample (ADR-0002, migrazione 0013): registri o carichi suoni tuoi, privati, da usare nello studio.
export const dynamic = "force-dynamic";
export const metadata = { title: "I miei sample · Deep Studio" };

export default async function Sample() {
  if (!hasSupabase()) return <SupabaseMissing />;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data } = await supabase.from("samples").select("id, nome, durata, bytes, path, created_at").order("created_at", { ascending: false });
  return (
    <div className="ds-stack">
      <div className="ds-row ds-row--between">
        <div>
          <h1 className="ds-heading">I miei sample</h1>
          <p className="ds-lead">Suoni tuoi da usare nello studio: una voce, un colpo, un loop. Sono privati: li senti solo tu.</p>
        </div>
        <Link href="/studio" className="ds-pad">
          Torna allo studio
        </Link>
      </div>
      <Libreria userId={user?.id ?? ""} initial={(data ?? []) as SampleRow[]} />
    </div>
  );
}

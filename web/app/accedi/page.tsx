import { redirect } from "next/navigation";
import { SupabaseMissing } from "@/components/SupabaseMissing";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { Onda } from "@/components/Onda";
import { LoginForm } from "./LoginForm";

// Sempre al momento della richiesta: dipende da chi ha fatto il login.
export const dynamic = "force-dynamic";

export const metadata = { title: "Accedi · Deep Studio" };

// next = dove tornare dopo il login (es. la pagina di un esercizio); solo percorsi del sito
const safe = (n?: string) =>
  n && n.startsWith("/") && !n.startsWith("//") ? n : "/studio";

export default async function Accedi({
  searchParams,
}: {
  searchParams: Promise<{ errore?: string; next?: string }>;
}) {
  if (!hasSupabase()) return <SupabaseMissing />;
  const supabase = await createClient();
  const { errore, next } = await searchParams;
  if ((await supabase.auth.getUser()).data.user) redirect(safe(next));

  return (
    <div className="ds-glow ds-enter">
      <p className="ds-home-kicker">Deep Studio</p>
      <h1 className="ds-home-title ds-enter-title">Entra nello studio.</h1>
      <section className="ds-module ds-enter-card">
        <h2 className="ds-module-title">Accedi</h2>
        {errore && (
          <p className="ds-message" data-tone="error" role="alert">
            Il link non è valido o è scaduto. Chiedine uno nuovo.
          </p>
        )}
        <LoginForm next={safe(next)} />
      </section>
      <Onda label="Un'onda che si muove piano" />
    </div>
  );
}

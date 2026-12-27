import Link from "next/link";
import { Onda } from "@/components/Onda";
import { hasSupabase } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// Sempre al momento della richiesta: dipende da chi ha fatto il login.
export const dynamic = "force-dynamic";

const COSE = ["Beat e Roll", "Mixer con bus e plugin", "10 lezioni guidate", "Il coach ti ascolta mentre suoni", "Link di ascolto", "Export per FL Studio"];

export default async function Home({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const cancellato = (await searchParams).account === "cancellato";
  let loggedIn = false;
  if (hasSupabase()) {
    const supabase = await createClient();
    loggedIn = !!(await supabase.auth.getUser()).data.user;
  }

  return (
    <div className="ds-glow ds-home">
      <section className="ds-home-hero">
        {cancellato && (
          <p className="ds-message" role="status">
            Il tuo account e tutto quello che c&apos;era dentro sono stati cancellati.
          </p>
        )}
        <p className="ds-home-kicker">House nel browser · con un coach</p>
        <h1 className="ds-home-title">Accendi lo studio.</h1>
        <p className="ds-home-lead">
          Crea la tua prima traccia house stasera, senza installare niente. Il coach vede il tuo progetto e ti guida passo
          per passo, anche a voce.
        </p>
        <Link href={loggedIn ? "/studio" : "/accedi"} className="ds-pad ds-pad--primary ds-home-cta">
          {loggedIn ? "Vai allo studio" : "Entra"}
        </Link>
        {!loggedIn && <p className="ds-home-note">Gratis · niente password: ti mando un link per email</p>}
      </section>
      <Onda />
      <ul className="ds-home-chips" aria-label="Cosa trovi nello studio">
        {COSE.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
    </div>
  );
}

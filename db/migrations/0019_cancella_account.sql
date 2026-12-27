-- 0019 · Cancella il mio account (27 dic 2026, docs/ADR-0006-cancella-account.md)
-- Il pulsante "Cancella il mio account" in Il tuo studio. Prima il browser toglie i file (bucket audio e samples nella
-- cartella dell'utente, copie dei link, degli esercizi e delle consegne in samples-pubblici: lib/account.ts), poi chiama
-- questa funzione. Cancella solo l'account di chi la chiama: tutte le righe con owner_id se ne vanno da sole (on delete
-- cascade: progetti, cronologia, chat e costi del coach, sample, link, esercizi con le consegne ricevute, consegne
-- mandate, segnalazioni, tracce e analisi). Le copie che gli studenti hanno fatto dei suoi esercizi restano loro
-- (projects.esercizio_id torna null). Niente service role key: basta il login.

create or replace function public.cancella_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Serve il login.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.cancella_account() from public, anon;
grant execute on function public.cancella_account() to authenticated;

-- Deep Studio · 0018 · pulizia dei file delle consegne (9 dic 2026, docs/ADR-0004-consegne.md)
-- Quando l'insegnante toglie un esercizio (o cancella il progetto), le consegne se ne vanno con lui (cascade), ma le copie
-- dei sample e delle registrazioni degli studenti in samples-pubblici/<codice della consegna>/ restavano: erano dello
-- studente, e solo lui poteva cancellarle. Ora l'insegnante può elencarle e cancellarle (non scriverle né sostituirle), solo
-- per le consegne dei suoi esercizi: il browser lo fa prima di togliere l'esercizio (unshareConsegne in share-samples.ts).

-- La policy non può guardare la tabella consegne da sola: la sua RLS fa vedere ogni riga solo allo studente, quindi per
-- l'insegnante sarebbe sempre vuota. Questa funzione risponde solo sì o no: "è la cartella di una consegna di un mio esercizio?"
create function public.cartella_consegna_mia(p_cartella text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consegne c join public.esercizi e on e.id = c.esercizio_id
    where c.codice = p_cartella and e.owner_id = (select auth.uid()));
$$;
revoke execute on function public.cartella_consegna_mia(text) from public, anon;
grant execute on function public.cartella_consegna_mia(text) to authenticated;

create policy "samples-pubblici: l'insegnante vede le cartelle delle consegne" on storage.objects
  for select to authenticated
  using (bucket_id = 'samples-pubblici' and public.cartella_consegna_mia((storage.foldername(name))[1]));

create policy "samples-pubblici: l'insegnante cancella le cartelle delle consegne" on storage.objects
  for delete to authenticated
  using (bucket_id = 'samples-pubblici' and public.cartella_consegna_mia((storage.foldername(name))[1]));

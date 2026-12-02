-- Deep Studio · 0014 · i sample nei link di ascolto e negli esercizi (2 dic 2026, ADR-0002)
-- I sample sono privati (bucket "samples"). Quando crei o aggiorni un link di ascolto o un esercizio, lo studio copia i soli
-- sample usati nel bucket "samples-pubblici", nella cartella che ha per nome il codice del link (<codice>/smp1.wav): chi
-- ha il link li sente (il codice è casuale, 24 caratteri), nessuno può elencarli. "Togli il link" cancella le copie.
-- I tuoi originali restano privati.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('samples-pubblici', 'samples-pubblici', true, 3145728, array['audio/wav']);

-- scrive, legge l'elenco e cancella solo chi possiede il link (o l'esercizio) con quel codice; ascoltare non passa di qui
-- (il bucket è pubblico: si scarica con l'indirizzo esatto del file)
create policy "samples-pubblici: gestisco le cartelle dei miei link" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'samples-pubblici'
    and (
      exists (select 1 from public.ascolti a where a.codice = (storage.foldername(name))[1] and a.owner_id = (select auth.uid()))
      or exists (select 1 from public.esercizi e where e.codice = (storage.foldername(name))[1] and e.owner_id = (select auth.uid()))
    )
  )
  with check (
    bucket_id = 'samples-pubblici'
    and (
      exists (select 1 from public.ascolti a where a.codice = (storage.foldername(name))[1] and a.owner_id = (select auth.uid()))
      or exists (select 1 from public.esercizi e where e.codice = (storage.foldername(name))[1] and e.owner_id = (select auth.uid()))
    )
  );

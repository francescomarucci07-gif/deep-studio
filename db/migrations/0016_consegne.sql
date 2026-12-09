-- Deep Studio · 0016 · consegne: lo studente manda il suo lavoro all'insegnante (9 dic 2026, docs/ADR-0004-consegne.md)
-- Nella copia di un esercizio lo studente preme "Manda all'insegnante": scrive un nome (l'insegnante non vede email né
-- account) e un messaggio, e parte una fotografia del progetto, come per i link di ascolto. L'insegnante non vede mai il
-- progetto vivo dello studente: solo le fotografie che lo studente ha scelto di mandare. Lo studente può aggiornarla o
-- ritirarla quando vuole (ritirarla = togliere il consenso). Se l'insegnante toglie l'esercizio, le consegne spariscono.
--
-- Sicurezza: RLS, lo studente vede e cambia solo le sue consegne, e può mandare solo un suo progetto copiato da quell'esercizio.
-- L'insegnante le legge con consegne_esercizio(id), che controlla che l'esercizio sia suo. I sample e le registrazioni
-- dello studente vanno nella cartella <codice> del bucket samples-pubblici (la policy sotto la apre anche alle consegne).

create table public.consegne (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade, -- lo studente
  esercizio_id  uuid not null references public.esercizi (id) on delete cascade,
  project_id    uuid not null unique references public.projects (id) on delete cascade,
  codice        text not null unique default replace(replace(encode(extensions.gen_random_bytes(18), 'base64'), '/', '_'), '+', '-'),
  nome          text not null check (length(btrim(nome)) between 1 and 60),
  messaggio     text not null default '' check (length(messaggio) <= 500),
  data          jsonb not null check (pg_column_size(data) < 200000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index consegne_esercizio_idx on public.consegne (esercizio_id);
create index consegne_owner_idx on public.consegne (owner_id);

alter table public.consegne enable row level security;
create policy "consegne: leggo le mie" on public.consegne
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "consegne: mando le mie" on public.consegne
  for insert to authenticated with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.projects p
      -- con il nome della tabella: senza, esercizio_id qui dentro sarebbe p.esercizio_id (sempre uguale a se stesso)
      where p.id = consegne.project_id and p.owner_id = (select auth.uid()) and p.esercizio_id = consegne.esercizio_id));
create policy "consegne: aggiorno le mie" on public.consegne
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "consegne: ritiro le mie" on public.consegne
  for delete to authenticated using (owner_id = (select auth.uid()));
-- dal sito si cambiano solo nome, messaggio, fotografia e data
revoke update on public.consegne from anon, authenticated;
grant update (nome, messaggio, data, updated_at) on public.consegne to authenticated;

-- L'insegnante: le consegne di un suo esercizio (vuoto se l'esercizio non è suo). Niente owner_id né project_id dello studente.
create function public.consegne_esercizio(p_esercizio uuid)
returns table (id uuid, codice text, nome text, messaggio text, data jsonb, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.codice, c.nome, c.messaggio, c.data, c.created_at, c.updated_at
  from public.consegne c join public.esercizi e on e.id = c.esercizio_id
  where c.esercizio_id = p_esercizio and e.owner_id = (select auth.uid())
  order by c.updated_at desc;
$$;
revoke execute on function public.consegne_esercizio(uuid) from public, anon;
grant execute on function public.consegne_esercizio(uuid) to authenticated;

-- Quante consegne ha ogni mio esercizio (per I miei esercizi, senza scaricare le fotografie)
create function public.consegne_conteggio()
returns table (esercizio_id uuid, consegne integer)
language sql stable security definer set search_path = '' as $$
  select c.esercizio_id, count(*)::integer
  from public.consegne c join public.esercizi e on e.id = c.esercizio_id
  where e.owner_id = (select auth.uid())
  group by c.esercizio_id;
$$;
revoke execute on function public.consegne_conteggio() from public, anon;
grant execute on function public.consegne_conteggio() to authenticated;

-- le copie pubbliche dei sample: ora anche nella cartella di una propria consegna
drop policy "samples-pubblici: gestisco le cartelle dei miei link" on storage.objects;
create policy "samples-pubblici: gestisco le cartelle dei miei link" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'samples-pubblici'
    and (
      exists (select 1 from public.ascolti a where a.codice = (storage.foldername(name))[1] and a.owner_id = (select auth.uid()))
      or exists (select 1 from public.esercizi e where e.codice = (storage.foldername(name))[1] and e.owner_id = (select auth.uid()))
      or exists (select 1 from public.consegne c where c.codice = (storage.foldername(name))[1] and c.owner_id = (select auth.uid()))
    )
  )
  with check (
    bucket_id = 'samples-pubblici'
    and (
      exists (select 1 from public.ascolti a where a.codice = (storage.foldername(name))[1] and a.owner_id = (select auth.uid()))
      or exists (select 1 from public.esercizi e where e.codice = (storage.foldername(name))[1] and e.owner_id = (select auth.uid()))
      or exists (select 1 from public.consegne c where c.codice = (storage.foldername(name))[1] and c.owner_id = (select auth.uid()))
    )
  );

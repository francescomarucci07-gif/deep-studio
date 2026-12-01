-- Deep Studio · 0013 · i sample propri (1 dic 2026, ADR-0002)
-- Ognuno registra o carica i suoi suoni e li usa nello studio. Il browser li converte prima di salvarli in WAV mono
-- 44,1 kHz 16 bit, al massimo 30 secondi (circa 2,6 MB). I file stanno nel bucket privato "samples", in una cartella per
-- persona (<utente>/<id>.wav); la tabella samples tiene nome, durata e peso. I sample non scadono: restano finché li
-- cancelli. Limiti per persona: 40 sample e 120 MB (li controlla il trigger qui sotto, come per le segnalazioni).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('samples', 'samples', false, 3145728, array['audio/wav']);

create policy "samples: leggo i miei file" on storage.objects
  for select to authenticated
  using (bucket_id = 'samples' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "samples: carico nella mia cartella" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'samples' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "samples: cancello i miei file" on storage.objects
  for delete to authenticated
  using (bucket_id = 'samples' and (storage.foldername(name))[1] = (select auth.uid())::text);

create table public.samples (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome        text not null check (length(btrim(nome)) between 1 and 60),
  durata      numeric(6, 3) not null check (durata > 0 and durata <= 30.5),
  bytes       integer not null check (bytes > 0 and bytes <= 3145728),
  path        text not null unique,
  created_at  timestamptz not null default now(),
  -- il file sta nella cartella di chi lo possiede
  check (path like owner_id::text || '/%')
);
create index samples_owner_idx on public.samples (owner_id, created_at desc);

alter table public.samples enable row level security;
create policy "samples: leggo i miei" on public.samples
  for select to authenticated using (owner_id = (select auth.uid()));
create policy "samples: creo i miei" on public.samples
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "samples: rinomino i miei" on public.samples
  for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "samples: cancello i miei" on public.samples
  for delete to authenticated using (owner_id = (select auth.uid()));
-- dal sito si cambia solo il nome
revoke update on public.samples from anon, authenticated;
grant update (nome) on public.samples to authenticated;

create function public.samples_limite()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.samples s where s.owner_id = new.owner_id) >= 40 then
    raise exception 'Hai già 40 sample: cancellane qualcuno per farne di nuovi.' using errcode = 'P0001';
  end if;
  if (select coalesce(sum(s.bytes), 0) from public.samples s where s.owner_id = new.owner_id) + new.bytes > 125829120 then
    raise exception 'Hai finito lo spazio per i sample (120 MB): cancellane qualcuno.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger samples_limite before insert on public.samples
  for each row execute function public.samples_limite();
-- la funzione serve solo al trigger: nessuno la chiama dal sito
revoke execute on function public.samples_limite() from public, anon, authenticated;

-- Deep Studio · 0015 · sample in MP3 (3 dic 2026, ADR-0003)
-- Le registrazioni nuove del piano gratuito si salvano in MP3 128 kbps mono (circa 1 MB al minuto), fino a 5 minuti, così
-- servono anche come clip audio nella Song. Il WAV sarà del piano Pro (che non c'è ancora): per ora nessuno ne salva di
-- nuovi. I WAV salvati prima restano e funzionano. Limiti per persona: 40 sample e 60 MB.

-- il bucket privato: solo MP3, fino a 6 MB (5 minuti a 128 kbps sono 4,7 MB)
update storage.buckets
set file_size_limit = 6291456, allowed_mime_types = array['audio/mpeg']
where id = 'samples';
-- le copie per i link e gli esercizi: MP3 nuovi e WAV di prima
update storage.buckets
set file_size_limit = 6291456, allowed_mime_types = array['audio/mpeg', 'audio/wav']
where id = 'samples-pubblici';

alter table public.samples drop constraint samples_durata_check;
alter table public.samples add constraint samples_durata_check check (durata > 0 and durata <= 300.5);
alter table public.samples drop constraint samples_bytes_check;
alter table public.samples add constraint samples_bytes_check check (bytes > 0 and bytes <= 6291456);
alter table public.samples add constraint samples_path_ext check (path ~ '\.(mp3|wav)$');

create or replace function public.samples_limite()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- il WAV è del piano Pro: finché non c'è, i sample nuovi sono MP3
  if new.path !~ '\.mp3$' then
    raise exception 'I sample nuovi si salvano in MP3 (il WAV sarà del piano Pro).' using errcode = 'P0001';
  end if;
  if (select count(*) from public.samples s where s.owner_id = new.owner_id) >= 40 then
    raise exception 'Hai già 40 sample: cancellane qualcuno per farne di nuovi.' using errcode = 'P0001';
  end if;
  if (select coalesce(sum(s.bytes), 0) from public.samples s where s.owner_id = new.owner_id) + new.bytes > 62914560 then
    raise exception 'Hai finito lo spazio per i sample (60 MB): cancellane qualcuno.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.samples_limite() from public, anon, authenticated;

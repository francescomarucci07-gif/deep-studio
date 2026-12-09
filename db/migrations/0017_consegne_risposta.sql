-- Deep Studio · 0017 · la risposta dell'insegnante a una consegna (9 dic 2026, docs/ADR-0004-consegne.md)
-- L'insegnante ascolta la consegna e scrive una risposta; lo studente la legge nella scheda dell'esercizio, nel suo
-- studio. La risposta sta nella riga della consegna: lo studente la vede (la sua riga, RLS) ma non la può cambiare
-- (le colonne che può aggiornare restano nome, messaggio, data e updated_at). L'insegnante la scrive solo con
-- consegna_rispondi(codice, testo), che controlla che l'esercizio sia suo. Se lo studente ritira la consegna, la risposta
-- se ne va con lei.

alter table public.consegne
  add column risposta    text not null default '' check (length(risposta) <= 1500),
  add column risposta_at timestamptz;

-- testo vuoto = tolgo la risposta. Restituisce false se la consegna non c'è o l'esercizio non è mio.
create function public.consegna_rispondi(p_codice text, p_risposta text)
returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  t text := left(btrim(coalesce(p_risposta, '')), 1500);
  quando timestamptz := case when t = '' then null else now() end;
begin
  if (select auth.uid()) is null then
    raise exception 'serve il login' using errcode = '42501';
  end if;
  update public.consegne c
     set risposta = t, risposta_at = quando
    from public.esercizi e
   where c.codice = p_codice and e.id = c.esercizio_id and e.owner_id = (select auth.uid());
  return found;
end;
$$;
revoke execute on function public.consegna_rispondi(text, text) from public, anon;
grant execute on function public.consegna_rispondi(text, text) to authenticated;

-- la lettura dell'insegnante ora porta anche la risposta (la firma cambia: la ricreo)
drop function public.consegne_esercizio(uuid);
create function public.consegne_esercizio(p_esercizio uuid)
returns table (id uuid, codice text, nome text, messaggio text, data jsonb, created_at timestamptz, updated_at timestamptz,
               risposta text, risposta_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.codice, c.nome, c.messaggio, c.data, c.created_at, c.updated_at, c.risposta, c.risposta_at
  from public.consegne c join public.esercizi e on e.id = c.esercizio_id
  where c.esercizio_id = p_esercizio and e.owner_id = (select auth.uid())
  order by c.updated_at desc;
$$;
revoke execute on function public.consegne_esercizio(uuid) from public, anon;
grant execute on function public.consegne_esercizio(uuid) to authenticated;

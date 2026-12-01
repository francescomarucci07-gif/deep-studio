-- Deep Studio · 0012 · una copia per studente (1 dic 2026)
-- Prima "Copia nel mio studio" premuto due volte creava due progetti uguali. Ora il progetto copiato ricorda da quale
-- esercizio viene (projects.esercizio_id): esercizio_copia restituisce la copia che lo studente ha già, e la pagina
-- dell'esercizio chiede esercizio_mia_copia per mostrare "Apri la tua copia". Se lo studente cancella la sua copia, ne può
-- fare una nuova; se l'insegnante toglie l'esercizio, le copie restano (esercizio_id torna vuoto).

alter table public.projects
  add column esercizio_id uuid references public.esercizi (id) on delete set null;
create index projects_esercizio_idx on public.projects (owner_id, esercizio_id) where esercizio_id is not null;

create or replace function public.esercizio_copia(p_codice text)
returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  e  public.esercizi%rowtype;
  nuovo uuid;
begin
  if me is null then
    raise exception 'serve il login' using errcode = '42501';
  end if;
  select * into e from public.esercizi where codice = p_codice;
  if not found then
    return null;
  end if;
  -- ce l'ha già: riapro quella (e non conto una copia in più)
  select p.id into nuovo from public.projects p where p.owner_id = me and p.esercizio_id = e.id order by p.created_at limit 1;
  if found then
    return nuovo;
  end if;
  insert into public.projects (owner_id, title, bpm, data, esercizio_id)
  values (
    me,
    left('Esercizio · ' || e.title, 120),
    greatest(60, least(200, coalesce(case when jsonb_typeof(e.data -> 'bpm') = 'number' then (e.data ->> 'bpm')::numeric end, 122))),
    e.data,
    e.id
  )
  returning id into nuovo;
  update public.esercizi set copie = copie + 1 where id = e.id;
  return nuovo;
end;
$$;

-- La copia che chi è loggato ha già di questo esercizio (null = nessuna). Solo con il login, solo i propri progetti.
create function public.esercizio_mia_copia(p_codice text)
returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id
  from public.projects p join public.esercizi e on e.id = p.esercizio_id
  where e.codice = p_codice and p.owner_id = (select auth.uid())
  order by p.created_at
  limit 1;
$$;
revoke execute on function public.esercizio_mia_copia(text) from public, anon;
grant execute on function public.esercizio_mia_copia(text) to authenticated;

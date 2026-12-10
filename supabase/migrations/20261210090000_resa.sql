-- Tågluffen (/resa): rutt, röster, förberedelser, packning, utgifter, dagbok och filer.
create table public.resa_settings (
  id int primary key default 1 check (id = 1),
  title text not null default 'Tågluffen 2027',
  start_date date not null,
  budget_sek numeric not null default 40000
);
create table public.resa_stops (
  id uuid primary key default gen_random_uuid(),
  sort double precision not null,
  name text not null,
  country text not null default '',
  lat double precision not null,
  lon double precision not null,
  nights int not null default 0 check (nights between 0 and 60),
  note text not null default '',
  leg jsonb not null default '{}',
  stay jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table public.resa_places (
  id uuid primary key default gen_random_uuid(),
  name text not null, country text not null default '',
  lat double precision not null, lon double precision not null,
  added_by text, created_at timestamptz not null default now()
);
create table public.resa_votes (
  place text not null,
  person text not null check (person in ('Hannes','Elvira')),
  vote smallint not null check (vote between 0 and 2),
  primary key (place, person)
);
create table public.resa_tasks (
  id uuid primary key default gen_random_uuid(),
  text text not null, note text not null default '', url text,
  due date, who text not null default 'Båda', done boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.resa_packing (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  list text not null check (list in ('gemensamt','hannes','elvira')),
  done boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create table public.resa_expenses (
  id uuid primary key default gen_random_uuid(),
  text text not null, amount numeric not null, currency text not null default 'SEK',
  sek numeric not null, category text not null default 'Övrigt',
  paid_by text not null check (paid_by in ('Hannes','Elvira','Gemensamt')),
  spent_on date not null default current_date,
  created_at timestamptz not null default now()
);
create table public.resa_diary (
  id uuid primary key default gen_random_uuid(),
  day date not null, place text not null default '', text text not null default '',
  author text not null, created_at timestamptz not null default now()
);
create table public.resa_files (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('biljett','foto')),
  path text not null unique, name text not null default '', mime text not null default '',
  stop_id uuid references public.resa_stops(id) on delete set null,
  diary_id uuid references public.resa_diary(id) on delete cascade,
  uploaded_by text, created_at timestamptz not null default now()
);
create index resa_files_stop_idx on public.resa_files(stop_id);
create index resa_files_diary_idx on public.resa_files(diary_id);

-- Bara Hannes och Elvira kommer åt något, precis som i resten av Hemma.
do $$ declare t text; begin
  foreach t in array array['resa_settings','resa_stops','resa_places','resa_votes','resa_tasks','resa_packing','resa_expenses','resa_diary','resa_files'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('create policy "hemma medlemmar" on public.%I for all to authenticated using ((select public.hemma_ar_medlem())) with check ((select public.hemma_ar_medlem()))', t);
    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end $$;

-- Byter hela rutten i ett svep så att den aldrig blir halv.
-- Stopp som finns kvar uppdateras, så att biljetter inte tappar sitt stopp.
create function public.resa_replace_route(p_stops jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare v jsonb;
begin
  if jsonb_typeof(p_stops) <> 'array' or jsonb_array_length(p_stops) < 2 then
    raise exception 'Rutten måste ha minst två stopp';
  end if;
  select jsonb_agg(s || jsonb_build_object('id', coalesce(s->>'id', gen_random_uuid()::text), 'n', n))
    into v from jsonb_array_elements(p_stops) with ordinality as x(s, n);
  delete from public.resa_stops where id not in (select (e->>'id')::uuid from jsonb_array_elements(v) e);
  insert into public.resa_stops (id, sort, name, country, lat, lon, nights, note, leg, stay)
  select (s->>'id')::uuid, (s->>'n')::float8, s->>'name', coalesce(s->>'country',''),
    (s->>'lat')::float8, (s->>'lon')::float8, coalesce((s->>'nights')::int,0), coalesce(s->>'note',''),
    coalesce(s->'leg','{}'::jsonb), coalesce(s->'stay','{}'::jsonb)
  from jsonb_array_elements(v) s
  on conflict (id) do update set sort=excluded.sort, name=excluded.name, country=excluded.country, lat=excluded.lat,
    lon=excluded.lon, nights=excluded.nights, note=excluded.note, leg=excluded.leg, stay=excluded.stay;
end $$;
revoke all on function public.resa_replace_route(jsonb) from public, anon;
grant execute on function public.resa_replace_route(jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit) values ('resa','resa',false,15728640) on conflict (id) do nothing;
create policy "resa filer" on storage.objects for all to authenticated
  using (bucket_id = 'resa' and (select public.hemma_ar_medlem()))
  with check (bucket_id = 'resa' and (select public.hemma_ar_medlem()));

insert into public.resa_settings (id, start_date) values (1, '2027-08-02');

insert into public.resa_tasks (text, note, url, due, who) values
 ('Bestäm om ni köper Interrailkort på rean', '25 % rabatt, enligt uppgift till 15 dec kl. 09.59. Går bara att lämna tillbaka inom 7 dagar. Ska börja användas inom 11 månader.', 'https://www.interrail.com/en/interrail-passes/global-pass', '2026-12-14', 'Båda'),
 ('Sök semester och lås datumen', 'Hannes: kolla även när höstterminen börjar på polisprogrammet.', null, '2027-01-31', 'Båda'),
 ('Boka nattågen med Nightjet', 'Liggplatserna tar slut först. Sätt rätt datum i appen innan ni bokar.', 'https://www.nightjet.com', '2027-02-28', 'Båda'),
 ('Boka boende', 'Välj fri avbokning så kan ni ändra er. Listan nedanför visar vilka städer som saknar boende.', 'https://www.booking.com', '2027-03-31', 'Båda'),
 ('Boka nattåget hem med Snälltåget', 'Bocka för "Jag har Interrail-kort". Sommarens biljetter är inte släppta än.', 'https://www.snalltaget.se/interrail', '2027-03-31', 'Båda'),
 ('Kolla att passen gäller', '', null, '2027-04-30', 'Båda'),
 ('Boka plats Köpenhamn–Hamburg', 'Platsbiljett krävs oftast på sommaren.', 'https://www.interrail.com/en/book-reservations', '2027-05-15', 'Båda'),
 ('Beställ EU-kort', 'För sjukvård utomlands. Gratis hos Försäkringskassan.', 'https://www.forsakringskassan.se', '2027-05-31', 'Båda'),
 ('Kolla reseskyddet i hemförsäkringen', '', null, '2027-06-30', 'Båda'),
 ('Ladda ner Rail Planner och lägg in korten', 'Det är där biljetten visas på tåget.', 'https://www.interrail.com', '2027-07-20', 'Båda'),
 ('Ladda ner offlinekartor i Google Maps', '', null, '2027-07-30', 'Båda');

insert into public.resa_packing (text, list)
select x, 'gemensamt' from unnest(array['Interrailkort i mobilen','Powerbank','Laddare och sladdar','Adapter för Schweiz','Liten första hjälpen','Värktabletter','Solkräm','Hänglås till förvaringsskåp','Tvättmedel i resestorlek','Tygkasse','Kortlek']) x;
insert into public.resa_packing (text, list)
select x, l from unnest(array['Pass','EU-kort','Ryggsäck','Dagsryggsäck','T-shirts','Shorts','Långbyxor','Underkläder och strumpor','Varm tröja till bergen','Regnjacka','Vandringsskor','Sandaler','Badkläder','Snabbtorkande handduk','Öronproppar och ögonmask','Necessär','Vattenflaska','Solglasögon']) x, unnest(array['hannes','elvira']) l;

-- Startrutt: förslaget på två veckor. Går att byta i appen.
insert into public.resa_stops (sort, name, country, lat, lon, nights, note, leg) values
 (1, 'Malmö', 'Sverige', 55.6091, 13.0007, 0, 'Åk på förmiddagen. Byt i Köpenhamn.', '{}'),
 (2, 'Hamburg', 'Tyskland', 53.5511, 9.9937, 0, 'Middag vid hamnen innan nattåget.', '{"mode":"tåg","minutes":330,"reservation":true,"note":"Via Köpenhamn. Platsbiljett krävs på sommaren.","url":"https://www.interrail.com/en/book-reservations"}'),
 (3, 'Zürich', 'Schweiz', 47.3779, 8.5403, 0, 'Bara byte. Frukost på stationen.', '{"mode":"tåg","minutes":725,"overnight":true,"reservation":true,"depart":"21:02","arrive":"09:05","note":"Nightjet. Tider från tidigare tidtabell.","url":"https://www.nightjet.com"}'),
 (4, 'Interlaken', 'Schweiz', 46.6863, 7.8632, 3, '', '{"mode":"tåg","minutes":125}'),
 (5, 'Gardasjön', 'Italien', 45.4713, 10.5379, 3, '', '{"mode":"tåg","minutes":345,"reservation":true,"note":"Via Milano till Desenzano. Schweiz–Milano kräver platsbiljett.","url":"https://www.interrail.com/en/book-reservations"}'),
 (6, 'Verona', 'Italien', 45.4384, 10.9916, 0, 'Lunch och promenad på vägen.', '{"mode":"tåg","minutes":25}'),
 (7, 'Venedig', 'Italien', 45.4408, 12.3155, 2, '', '{"mode":"tåg","minutes":75}'),
 (8, 'Florens', 'Italien', 43.7696, 11.2558, 2, '', '{"mode":"tåg","minutes":135,"reservation":true,"note":"Snabbtåg, platsbiljett ca 13 euro var.","url":"https://www.interrail.com/en/book-reservations"}'),
 (9, 'Bologna', 'Italien', 44.4949, 11.3426, 0, 'Lämna väskorna och ät en riktigt lång middag.', '{"mode":"tåg","minutes":40,"note":"Snabbtåg kräver plats, regionaltåg tar längre tid men är fria."}'),
 (10, 'München', 'Tyskland', 48.1372, 11.5756, 1, '', '{"mode":"tåg","minutes":640,"overnight":true,"reservation":true,"depart":"22:54","arrive":"09:33","note":"Nightjet. Tider från tidigare tidtabell.","url":"https://www.nightjet.com"}'),
 (11, 'Hamburg', 'Tyskland', 53.5511, 9.9937, 0, 'Kvällen i Hamburg innan nattåget.', '{"mode":"tåg","minutes":360,"note":"ICE. Ingen platsbiljett krävs."}'),
 (12, 'Malmö', 'Sverige', 55.6091, 13.0007, 0, '', '{"mode":"tåg","minutes":405,"overnight":true,"reservation":true,"depart":"23:59","arrive":"06:45","note":"Snälltåget. Preliminär tid, kolla att tåget går just den dagen.","url":"https://www.snalltaget.se/interrail"}');

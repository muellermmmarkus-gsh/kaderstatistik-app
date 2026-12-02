-- Migration 047: Spieler/Trainer aus dem Team-Mittelwert der Statistik ausnehmen
-- Im Supabase SQL Editor ausfuehren. Setzt migration_040_last_activity.sql voraus.
--
-- stats_exclusions: wer je Team und Saison NICHT in den Mittelwert der
-- Statistik einfliesst (Haken "... in Statistik einbeziehen" entfernt).
-- Gilt fuer alle Trainer des Teams sowie fuer Saison-, Monatsansicht und
-- CSV-Export. Kein Eintrag = einbezogen (Standard).

begin;

create table if not exists stats_exclusions (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null default public.current_team_id() references teams(id) on delete cascade,
  season text not null,
  person_type text not null check (person_type in ('player', 'trainer')),
  person_id uuid not null,
  created_at timestamptz not null default now(),
  unique (team_id, season, person_type, person_id)
);

alter table stats_exclusions enable row level security;

drop policy if exists "team read stats_exclusions" on stats_exclusions;
create policy "team read stats_exclusions" on stats_exclusions
  for select to authenticated using (is_member() and team_id = current_team_id());
drop policy if exists "team trainer write stats_exclusions" on stats_exclusions;
create policy "team trainer write stats_exclusions" on stats_exclusions
  for all to authenticated
  using (is_trainer() and team_id = current_team_id())
  with check (is_trainer() and team_id = current_team_id());

drop trigger if exists touch_last_activity on stats_exclusions;
create trigger touch_last_activity after insert or update or delete on stats_exclusions
  for each statement execute function public.touch_last_activity();

commit;

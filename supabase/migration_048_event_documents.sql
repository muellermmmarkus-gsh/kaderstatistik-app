-- Migration 048: Dokumente je Termin (z.B. Spielberichtsbogen)
-- Im Supabase SQL Editor ausfuehren. Setzt migration_033_teams.sql und
-- migration_040_last_activity.sql voraus.
--
-- Dokumente enthalten personenbezogene Daten (Passnummern, Namen von
-- Kindern). Deshalb ein PRIVATER Bucket: Dateien sind nur ueber kurzlebige
-- signierte Links abrufbar und nur fuer Mitglieder des eigenen Teams.
-- Pfad im Bucket: <team_id>/<event_id>/<zufaellige-id>.<endung>

begin;

-- 1. Tabelle --------------------------------------------------------------------

create table if not exists event_documents (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null default public.current_team_id() references teams(id) on delete cascade,
  event_id uuid not null references events(id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists event_documents_event_id_idx on event_documents(event_id);

alter table event_documents enable row level security;

drop policy if exists "team read event_documents" on event_documents;
create policy "team read event_documents" on event_documents
  for select to authenticated using (is_member() and team_id = current_team_id());

drop policy if exists "team trainer write event_documents" on event_documents;
create policy "team trainer write event_documents" on event_documents
  for all to authenticated
  using (is_trainer() and team_id = current_team_id())
  with check (is_trainer() and team_id = current_team_id() and event_in_my_team(event_id));

drop trigger if exists touch_last_activity on event_documents;
create trigger touch_last_activity after insert or update or delete on event_documents
  for each statement execute function public.touch_last_activity();

-- 2. Privater Storage-Bucket (max. 10 MB je Datei) -----------------------------

insert into storage.buckets (id, name, public, file_size_limit)
values ('event-documents', 'event-documents', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;

drop policy if exists "team read event-documents" on storage.objects;
create policy "team read event-documents" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'event-documents'
    and is_member()
    and (storage.foldername(name))[1] = current_team_id()::text
  );

drop policy if exists "team trainer write event-documents" on storage.objects;
create policy "team trainer write event-documents" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'event-documents'
    and is_trainer()
    and (storage.foldername(name))[1] = current_team_id()::text
  );

drop policy if exists "team trainer delete event-documents" on storage.objects;
create policy "team trainer delete event-documents" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'event-documents'
    and is_trainer()
    and (storage.foldername(name))[1] = current_team_id()::text
  );

commit;

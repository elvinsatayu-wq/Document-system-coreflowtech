-- =====================================================================================
-- Migration 004: one active device per account (single active session).
--
-- For a project already set up with supabase/schema.sql. Run this file once in the SQL
-- Editor (Supabase Dashboard -> SQL Editor -> New query -> paste -> Run). It is
-- self-contained and runs in one transaction: if any step fails, nothing is changed.
-- Running it again changes nothing.
--
-- What changes:
--   * New table public.user_sessions: one row per account with the session_token of the
--     device that signed in last. Each account reads, inserts and updates only its own row.
--   * The table is added to the supabase_realtime publication, so an open page on another
--     device hears the UPDATE at once and signs itself out (components/session-guard.tsx).
-- =====================================================================================

begin;

create table if not exists public.user_sessions (
  user_id       uuid primary key references auth.users (id) on delete cascade,
  session_token text not null check (btrim(session_token) <> ''),
  updated_at    timestamptz not null default now()
);

alter table public.user_sessions enable row level security;

drop policy if exists "own session read" on public.user_sessions;
drop policy if exists "own session insert" on public.user_sessions;
drop policy if exists "own session update" on public.user_sessions;
create policy "own session read" on public.user_sessions for select to authenticated
  using (user_id = auth.uid());
create policy "own session insert" on public.user_sessions for insert to authenticated
  with check (user_id = auth.uid());
create policy "own session update" on public.user_sessions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.user_sessions from public, anon;
grant select, insert, update on public.user_sessions to authenticated;

-- Realtime: send changes of this table to subscribed pages (RLS decides who hears them).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'user_sessions'
     ) then
    alter publication supabase_realtime add table public.user_sessions;
  end if;
end $$;

commit;

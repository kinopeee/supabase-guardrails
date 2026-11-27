-- Multi-tenant pattern: membership checks through a helper in a private schema.
create schema if not exists private;

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null
);
create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member',
  primary key (team_id, user_id)
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  title text not null
);
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.projects enable row level security;

create function private.is_team_member(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.team_members m
    where m.team_id = p_team_id and m.user_id = (select auth.uid())
  );
$$;

create policy "Members can see their teams" on public.teams
  for select to authenticated using (private.is_team_member(id));
create policy "Members can see team members" on public.team_members
  for select to authenticated using (private.is_team_member(team_id));
create policy "Members can read projects" on public.projects
  for select to authenticated using (private.is_team_member(team_id));
create policy "Members can update projects" on public.projects
  for update to authenticated
  using (private.is_team_member(team_id))
  with check (private.is_team_member(team_id));
create policy "Owners can delete projects" on public.projects
  for delete to authenticated
  using (exists (
    select 1 from public.team_members m
    where m.team_id = projects.team_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  ));

-- Admin checks read app_metadata, which only the server can change.
create policy "Admins can delete teams" on public.teams
  for delete to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- A view that respects the caller's RLS.
create view public.my_projects with (security_invoker = true) as
  select p.id, p.title, t.name as team_name
  from public.projects p join public.teams t on t.id = p.team_id;

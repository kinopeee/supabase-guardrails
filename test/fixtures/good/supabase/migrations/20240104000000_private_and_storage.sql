-- Tables outside the API-exposed schemas do not need RLS.
create table private.stripe_events (
  id text primary key,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

-- A public-schema table that the API roles cannot reach at all.
create table public.internal_jobs (
  id bigint generated always as identity primary key,
  kind text not null
);
revoke all on table public.internal_jobs from anon, authenticated;

-- Staging table created and dropped in the same migration: no data is lost.
create table public.import_staging (raw jsonb);
drop table public.import_staging;

-- Restrictive policies only narrow access.
create policy "Only verified users" on public.todos as restrictive
  for all to authenticated
  using ((select auth.jwt() ->> 'email_verified')::boolean);

-- Storage: users manage files in their own folder.
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
create policy "Users can upload their own avatar" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users can delete their own avatar" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (select auth.uid())::text = owner_id);

-- Re-creating a policy is not destructive.
drop policy if exists "Users can delete their own todos" on public.todos;
create policy "Users can delete their own todos" on public.todos
  for delete to authenticated using ((select auth.uid()) = user_id);

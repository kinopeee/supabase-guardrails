create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task text not null check (char_length(task) > 0),
  is_done boolean not null default false,
  inserted_at timestamptz not null default now()
);
alter table public.todos enable row level security;

create policy "Users can read their own todos" on public.todos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own todos" on public.todos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own todos" on public.todos
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own todos" on public.todos
  for delete to authenticated using ((select auth.uid()) = user_id);

create index todos_user_id_idx on public.todos (user_id);

-- Backfill that only touches unfilled rows (safe to re-run).
alter table public.todos add column priority smallint;
update public.todos set priority = 0 where priority is null;

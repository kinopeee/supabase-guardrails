-- Posts and comments for the community feed
create table public.posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references auth.users (id),
  title text not null,
  body text,
  created_at timestamptz not null default now()
);
alter table public.posts enable row level security;

-- The feed is public; only authors can write their own posts.
create policy "Anyone can read posts" on public.posts for select using (true);
create policy "Users can create their own posts" on public.posts
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Users can update their own posts" on public.posts
  for update to authenticated using ((select auth.uid()) = author_id) with check ((select auth.uid()) = author_id);
create policy "Users can delete their own posts" on public.posts
  for delete to authenticated using ((select auth.uid()) = author_id);

create table public.comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  author_id uuid not null references auth.users (id),
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.comments enable row level security;

create policy "Anyone can read comments" on public.comments for select using (true);
create policy "Users can create their own comments" on public.comments
  for insert to authenticated with check ((select auth.uid()) = author_id);
create policy "Logged in users can edit comments" on public.comments
  for update to authenticated
  using ((select auth.uid()) = author_id)
  with check ((select auth.uid()) = author_id);

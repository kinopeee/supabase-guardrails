-- The pattern from Supabase's user-management guide: a public profile per user.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  avatar_url text,
  updated_at timestamptz
);
alter table public.profiles enable row level security;

-- Intentionally public (usernames and avatars): reported as low/informational only.
create policy "Public profiles are viewable by everyone" on public.profiles -- expect: rls_policy_always_true:low
  for select using (true);

create policy "Users can insert their own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

create policy "Users can update their own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Trigger that creates a profile on sign-up: SECURITY DEFINER with a pinned search_path.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username)
  values (new.id, new.raw_user_meta_data ->> 'username');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

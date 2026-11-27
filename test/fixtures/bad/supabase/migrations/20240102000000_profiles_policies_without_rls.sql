-- Policies are written, but RLS is never switched on, so they do nothing.
create table public.profiles ( -- expect: policy_exists_rls_disabled:high
  id uuid primary key references auth.users (id) on delete cascade,
  username text unique,
  email text
);

-- Public read of a table that holds email addresses.
create policy "Profiles are viewable by everyone" on public.profiles -- expect: rls_policy_always_true:medium
  for select using (true);

create policy "Users can update own profile" on public.profiles
  for update using ((select auth.uid()) = id);

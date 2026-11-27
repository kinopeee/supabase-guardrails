create table public.notes (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users (id),
  title text not null,
  body text
);
alter table public.notes enable row level security;

-- Anyone on the internet can change every note.
create policy "Anyone can edit notes" on public.notes -- expect: rls_policy_always_true:high
  for update to anon, authenticated using (true);

-- Only checks "logged in", not "owns the row". Anyone can sign up.
create policy "Logged in users can delete notes" on public.notes -- expect: rls_policy_missing_owner_check:medium
  for delete to authenticated using (auth.role() = 'authenticated');

-- A tautology is still "allow everything".
create policy "Full access" on public.notes for all using (1 = 1); -- expect: rls_policy_always_true:high

-- Users could create notes that claim to belong to someone else.
create policy "Anyone signed in can insert" on public.notes -- expect: rls_policy_always_true:medium
  for insert to authenticated with check (true);

-- user_metadata is editable by the user, so this "admin" check can be faked.
create policy "Admins can read all notes" on public.notes -- expect: rls_references_user_metadata:high
  for select to authenticated
  using ((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');

-- Permissive DELETE without USING matches every row.
create policy "Cleanup" on public.notes as permissive for delete to anon; -- expect: rls_policy_always_true:high

-- Waitlist sign-ups: intentional for a public form, but still worth a warning.
create table public.waitlist (
  id bigint generated always as identity primary key,
  email text not null
);
alter table public.waitlist enable row level security;
create policy "Anyone can join the waitlist" on public.waitlist -- expect: rls_policy_always_true:medium
  for insert to anon with check (true);

-- Storage: anyone can delete any file in the bucket (no owner check).
create policy "Anyone can delete avatars" on storage.objects -- expect: rls_policy_missing_owner_check:medium
  for delete using (bucket_id = 'avatars');

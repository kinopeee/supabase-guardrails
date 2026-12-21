/**
 * Before/after examples for docs/rules.md. test/docs.test.ts runs every example through the
 * checker: `bad` must report the rule and `good` must not.
 */
export type ExampleKind =
  | { kind: "sql" }
  | { kind: "env"; file: string; gitignored: boolean }
  | { kind: "code"; file: string }
  | { kind: "shell"; fixture: "bad" | "good" };

export type RuleExample = ExampleKind & { bad: string; good: string; note?: string };

// guardrails-ignore service_role_key_exposed: fake key used only in documentation examples
const FAKE_SECRET = "sb_secret_EXAMPLEdoNotUseThisKey0000";

export const RULE_EXAMPLES: Record<string, RuleExample> = {
  rls_disabled_in_public: {
    kind: "sql",
    bad: `create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  title text not null
);`,
    good: `create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  title text not null
);
alter table public.todos enable row level security;

create policy "Users can read their own todos" on public.todos
  for select to authenticated using ((select auth.uid()) = user_id);`,
  },
  policy_exists_rls_disabled: {
    kind: "sql",
    bad: `create table public.notes (id bigint primary key, user_id uuid not null);
create policy "Owners read notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);`,
    good: `create table public.notes (id bigint primary key, user_id uuid not null);
alter table public.notes enable row level security;
create policy "Owners read notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);`,
  },
  rls_enabled_no_policy: {
    kind: "sql",
    bad: `create table public.messages (id bigint primary key, user_id uuid not null, body text);
alter table public.messages enable row level security;`,
    good: `create table public.messages (id bigint primary key, user_id uuid not null, body text);
alter table public.messages enable row level security;
create policy "Users read their own messages" on public.messages
  for select to authenticated using ((select auth.uid()) = user_id);`,
    note: "Reported as low: the table is safe, but the app will see no rows. Add a policy; never disable RLS to \"fix\" empty results.",
  },
  rls_policy_always_true: {
    kind: "sql",
    bad: `create table public.comments (id bigint primary key, user_id uuid not null, body text);
alter table public.comments enable row level security;
create policy "Anyone can edit comments" on public.comments
  for update to authenticated using (true);`,
    good: `create table public.comments (id bigint primary key, user_id uuid not null, body text);
alter table public.comments enable row level security;
create policy "Authors can edit their comments" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);`,
  },
  rls_policy_missing_owner_check: {
    kind: "sql",
    bad: `create table public.posts (id bigint primary key, user_id uuid not null, body text);
alter table public.posts enable row level security;
create policy "Signed-in users can delete posts" on public.posts
  for delete to authenticated using (auth.uid() is not null);`,
    good: `create table public.posts (id bigint primary key, user_id uuid not null, body text);
alter table public.posts enable row level security;
create policy "Authors can delete their posts" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);`,
  },
  rls_references_user_metadata: {
    kind: "sql",
    bad: `create table public.reports (id bigint primary key, body text);
alter table public.reports enable row level security;
create policy "Admins read reports" on public.reports
  for select to authenticated
  using ((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');`,
    good: `create table public.reports (id bigint primary key, body text);
alter table public.reports enable row level security;
create policy "Admins read reports" on public.reports
  for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');`,
  },
  security_definer_view: {
    kind: "sql",
    bad: `create table public.orders (id bigint primary key, user_id uuid not null, total numeric);
alter table public.orders enable row level security;
create policy "Owners read orders" on public.orders
  for select to authenticated using ((select auth.uid()) = user_id);
create view public.order_totals as select user_id, sum(total) as total from public.orders group by user_id;`,
    good: `create table public.orders (id bigint primary key, user_id uuid not null, total numeric);
alter table public.orders enable row level security;
create policy "Owners read orders" on public.orders
  for select to authenticated using ((select auth.uid()) = user_id);
create view public.order_totals with (security_invoker = true) as
  select user_id, sum(total) as total from public.orders group by user_id;`,
  },
  auth_users_exposed: {
    kind: "sql",
    bad: `create view public.members as select id, email from auth.users;`,
    good: `create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text
);
alter table public.profiles enable row level security;
create policy "Profiles are readable by signed-in users" on public.profiles
  for select to authenticated using (true);`,
    note: "The good version publishes only the columns you choose, from a table protected by RLS (reading every profile is intended here, so this is reported only as low).",
  },
  function_search_path_mutable: {
    kind: "sql",
    bad: `create function public.handle_new_user() returns trigger
language plpgsql security definer as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;`,
    good: `create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;`,
  },
  dynamic_sql_injection: {
    kind: "sql",
    bad: `create function public.find_notes(p_title text) returns setof public.notes
language plpgsql security definer set search_path = '' as $$
begin
  return query execute 'select * from public.notes where title = ''' || p_title || '''';
end;
$$;`,
    good: `create function public.find_notes(p_title text) returns setof public.notes
language plpgsql security definer set search_path = '' as $$
begin
  return query execute 'select * from public.notes where title = $1' using p_title;
end;
$$;`,
    note: "Use USING for values. Use format %I only for table or column names, and prefer choosing sort fragments from fixed allowed strings.",
  },
  drop_table: {
    kind: "sql",
    bad: `drop table public.orders;`,
    good: `alter table public.orders rename to orders_deprecated;`,
    note: "Rename first, ship the app change, and drop in a later migration after a backup.",
  },
  drop_column: {
    kind: "sql",
    bad: `alter table public.profiles drop column bio;`,
    good: `alter table public.profiles rename column bio to bio_deprecated;`,
  },
  drop_schema: {
    kind: "sql",
    bad: `drop schema public cascade;`,
    good: `-- Reset your local database instead: supabase db reset`,
  },
  truncate: {
    kind: "sql",
    bad: `truncate public.orders;`,
    good: `delete from public.orders where created_at < now() - interval '1 year';`,
  },
  delete_without_where: {
    kind: "sql",
    bad: `delete from public.sessions;`,
    good: `delete from public.sessions where expires_at < now();`,
  },
  update_without_where: {
    kind: "sql",
    bad: `update public.profiles set plan = 'free';`,
    good: `update public.profiles set plan = 'free' where plan is null;`,
  },
  service_role_key_exposed: {
    kind: "env",
    file: ".env.local",
    gitignored: true,
    bad: `NEXT_PUBLIC_SUPABASE_URL=https://xyzcompany.supabase.co
NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=${FAKE_SECRET}`,
    good: `NEXT_PUBLIC_SUPABASE_URL=https://xyzcompany.supabase.co
SUPABASE_SERVICE_ROLE_KEY=${FAKE_SECRET}`,
    note: "JWT keys are decoded: only a `role` claim of `service_role` is reported. The anon key and `sb_publishable_...` keys are public by design and never reported.",
  },
  secret_in_public_env: {
    kind: "env",
    file: ".env.local",
    gitignored: true,
    bad: `VITE_STRIPE_SECRET_KEY=sk_live_EXAMPLEdoNotUse000`,
    good: `STRIPE_SECRET_KEY=sk_live_EXAMPLEdoNotUse000`,
  },
  service_role_key_in_client: {
    kind: "code",
    file: "src/components/AdminPanel.tsx",
    bad: `"use client";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);`,
    good: `"use client";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);`,
  },
  env_file_not_gitignored: {
    kind: "env",
    file: ".env",
    gitignored: false,
    bad: `SUPABASE_SERVICE_ROLE_KEY=${FAKE_SECRET}`,
    good: `# Committed template: real values live in .env.local, which is gitignored
SUPABASE_SERVICE_ROLE_KEY=`,
  },
  remote_db_reset: {
    kind: "shell",
    fixture: "good",
    bad: `supabase db reset --linked`,
    good: `supabase db reset`,
  },
  unsafe_db_push: {
    kind: "shell",
    fixture: "bad",
    bad: `supabase db push`,
    good: `supabase db push --dry-run`,
    note: "Blocked only while `supabase/migrations` contains high-severity findings. Fix them, then push.",
  },
  migration_file_deleted: {
    kind: "shell",
    fixture: "good",
    bad: `rm supabase/migrations/20240102000000_todos.sql`,
    good: `supabase migration new revert_todos_change`,
    note: "The hook asks for confirmation instead of blocking: deleting a migration that never ran is fine.",
  },
  sql_parse_error: {
    kind: "sql",
    bad: `create tabel public.items (id bigint primary key);`,
    good: `create table public.items (id bigint primary key);
alter table public.items enable row level security;`,
  },
};

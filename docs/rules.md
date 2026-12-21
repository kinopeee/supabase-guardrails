# Rules

<!-- Generated from src/rules/catalog.ts and src/rules/examples.ts by `npm run docs`. Do not edit by hand. -->

Every example below is checked by the test suite: the **Bad** version must be reported and the **Good** version must not.

**Severities.** `high` means a real problem that agent hooks block and CI fails on by default. `medium` is reported and shown to the agent, but does not block (it is often right, sometimes intentional). `low` is information.

Rule IDs match [Supabase splinter](https://github.com/supabase/splinter) (the lints behind the dashboard's Security Advisor) where one exists, so a finding here and an advisor warning on your live database mean the same thing.

To accept a finding on purpose, put a comment on the line above it. A reason is required:

```sql
-- guardrails-ignore rls_policy_always_true: product catalog is public on purpose
create policy "Anyone can read products" on public.products for select using (true);
```

| Rule | Max severity | splinter |
| --- | --- | --- |
| [`rls_disabled_in_public`](#rls_disabled_in_public) | high | `0013_rls_disabled_in_public` |
| [`policy_exists_rls_disabled`](#policy_exists_rls_disabled) | high | `0007_policy_exists_rls_disabled` |
| [`rls_enabled_no_policy`](#rls_enabled_no_policy) | low | `0008_rls_enabled_no_policy` |
| [`rls_policy_always_true`](#rls_policy_always_true) | high | `0024_rls_policy_always_true` |
| [`rls_policy_missing_owner_check`](#rls_policy_missing_owner_check) | medium |  |
| [`rls_references_user_metadata`](#rls_references_user_metadata) | high | `0015_rls_references_user_metadata` |
| [`security_definer_view`](#security_definer_view) | high | `0010_security_definer_view` |
| [`auth_users_exposed`](#auth_users_exposed) | high | `0002_auth_users_exposed` |
| [`function_search_path_mutable`](#function_search_path_mutable) | medium | `0011_function_search_path_mutable` |
| [`dynamic_sql_injection`](#dynamic_sql_injection) | high |  |
| [`drop_table`](#drop_table) | high |  |
| [`drop_column`](#drop_column) | high |  |
| [`drop_schema`](#drop_schema) | high |  |
| [`truncate`](#truncate) | high |  |
| [`delete_without_where`](#delete_without_where) | high |  |
| [`update_without_where`](#update_without_where) | medium |  |
| [`service_role_key_exposed`](#service_role_key_exposed) | high |  |
| [`secret_in_public_env`](#secret_in_public_env) | high |  |
| [`service_role_key_in_client`](#service_role_key_in_client) | medium |  |
| [`env_file_not_gitignored`](#env_file_not_gitignored) | medium |  |
| [`remote_db_reset`](#remote_db_reset) | high |  |
| [`unsafe_db_push`](#unsafe_db_push) | high |  |
| [`migration_file_deleted`](#migration_file_deleted) | medium |  |
| [`sql_parse_error`](#sql_parse_error) | low |  |

## Access control (RLS, policies, views)

### rls_disabled_in_public

**Table in an API-exposed schema without Row Level Security.** Severity: high. splinter: `0013_rls_disabled_in_public`.

Why: Supabase serves every table in the public schema over its REST API, and the anon key that unlocks that API is shipped inside your website, so without RLS anyone can read, change, or delete every row.

Row Level Security (RLS) is the switch that makes Postgres check a policy for every row a user tries to read or write. In Supabase, tables in the `public` schema (and any other schema listed under `[api] schemas` in `supabase/config.toml`) are reachable from the browser. With RLS off, the only thing between the internet and your data is the anon key, which is public by design. Enable RLS in the same migration that creates the table, then add policies that describe who may do what.

Bad:

```sql
create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  title text not null
);
```

Good:

```sql
create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  title text not null
);
alter table public.todos enable row level security;

create policy "Users can read their own todos" on public.todos
  for select to authenticated using ((select auth.uid()) = user_id);
```

### policy_exists_rls_disabled

**Policies were written but RLS is not enabled.** Severity: high. splinter: `0007_policy_exists_rls_disabled`.

Why: Policies do nothing until RLS is enabled on the table, so the rules you wrote are silently ignored and the table is wide open.

`CREATE POLICY` only describes rules; `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` turns them on. This is an easy mistake because everything looks right when you read the migration.

Bad:

```sql
create table public.notes (id bigint primary key, user_id uuid not null);
create policy "Owners read notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);
```

Good:

```sql
create table public.notes (id bigint primary key, user_id uuid not null);
alter table public.notes enable row level security;
create policy "Owners read notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);
```

### rls_enabled_no_policy

**RLS is enabled but the table has no policies.** Severity: low. splinter: `0008_rls_enabled_no_policy`.

Why: This is safe (nobody can use the table through the API), but your app will see empty results, and the tempting "fix" of disabling RLS would expose the table.

With RLS on and no policies, every API request is denied. That is correct for tables only your server touches with the service role. If your app needs the data, add a policy instead of disabling RLS.

Bad:

```sql
create table public.messages (id bigint primary key, user_id uuid not null, body text);
alter table public.messages enable row level security;
```

Good:

```sql
create table public.messages (id bigint primary key, user_id uuid not null, body text);
alter table public.messages enable row level security;
create policy "Users read their own messages" on public.messages
  for select to authenticated using ((select auth.uid()) = user_id);
```

Reported as low: the table is safe, but the app will see no rows. Add a policy; never disable RLS to "fix" empty results.

### rls_policy_always_true

**Policy that allows everything (USING (true) / WITH CHECK (true)).** Severity: high. splinter: `0024_rls_policy_always_true`.

Severity detail: high for UPDATE/DELETE/ALL; medium for INSERT, and for SELECT on tables with personal-looking columns (email, phone, ...); low for other SELECT policies (public read is often intentional).

Why: A policy whose condition is always true gives every user (and for `anon`/default roles, every visitor) the same power over every row, which is the same as having no RLS.

`USING (true)` means "this policy matches every row". For SELECT that can be intentional (a public blog). For UPDATE, DELETE or ALL it lets any visitor or any signed-up user modify or delete everyone's data. A permissive policy without a USING clause behaves the same way. Remember that anyone can sign up, so `TO authenticated` does not make a true-policy safe.

Bad:

```sql
create table public.comments (id bigint primary key, user_id uuid not null, body text);
alter table public.comments enable row level security;
create policy "Anyone can edit comments" on public.comments
  for update to authenticated using (true);
```

Good:

```sql
create table public.comments (id bigint primary key, user_id uuid not null, body text);
alter table public.comments enable row level security;
create policy "Authors can edit their comments" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
```

### rls_policy_missing_owner_check

**Write policy that never checks who the user is.** Severity: medium.

Why: The policy only checks that someone is logged in (or nothing about the user at all), so any signed-up user can change or delete rows that belong to other people.

Policies for UPDATE, DELETE and ALL should compare the row's owner to the current user, for example `(select auth.uid()) = user_id`. Checks like `auth.role() = 'authenticated'` or `auth.uid() is not null` only prove the user is signed in, and anyone can sign up. This is reported as medium because team-shared tables sometimes do this on purpose.

Bad:

```sql
create table public.posts (id bigint primary key, user_id uuid not null, body text);
alter table public.posts enable row level security;
create policy "Signed-in users can delete posts" on public.posts
  for delete to authenticated using (auth.uid() is not null);
```

Good:

```sql
create table public.posts (id bigint primary key, user_id uuid not null, body text);
alter table public.posts enable row level security;
create policy "Authors can delete their posts" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);
```

### rls_references_user_metadata

**Policy trusts user_metadata.** Severity: high. splinter: `0015_rls_references_user_metadata`.

Why: Users can edit their own user_metadata from the browser, so a policy that reads it (for example to check a role) can be bypassed by anyone.

`auth.jwt() -> 'user_metadata'` and `auth.users.raw_user_meta_data` are writable by the user through `supabase.auth.updateUser()`. Store roles and permissions in `app_metadata` (only the server can change it) or in your own table protected by RLS.

Bad:

```sql
create table public.reports (id bigint primary key, body text);
alter table public.reports enable row level security;
create policy "Admins read reports" on public.reports
  for select to authenticated
  using ((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin');
```

Good:

```sql
create table public.reports (id bigint primary key, body text);
alter table public.reports enable row level security;
create policy "Admins read reports" on public.reports
  for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
```

### security_definer_view

**View in an exposed schema that bypasses RLS.** Severity: high. splinter: `0010_security_definer_view`.

Severity detail: high when the view reads a table protected by RLS; medium otherwise.

Why: Views run with the permissions of their owner (usually an admin), so a view in the public schema can hand every row of an RLS-protected table to any visitor.

Since Postgres 15 you can create views with `WITH (security_invoker = true)` so they respect the RLS policies of the person querying them. Without it, the view ignores RLS on the tables it reads.

Bad:

```sql
create table public.orders (id bigint primary key, user_id uuid not null, total numeric);
alter table public.orders enable row level security;
create policy "Owners read orders" on public.orders
  for select to authenticated using ((select auth.uid()) = user_id);
create view public.order_totals as select user_id, sum(total) as total from public.orders group by user_id;
```

Good:

```sql
create table public.orders (id bigint primary key, user_id uuid not null, total numeric);
alter table public.orders enable row level security;
create policy "Owners read orders" on public.orders
  for select to authenticated using ((select auth.uid()) = user_id);
create view public.order_totals with (security_invoker = true) as
  select user_id, sum(total) as total from public.orders group by user_id;
```

### auth_users_exposed

**View exposes auth.users to the API.** Severity: high. splinter: `0002_auth_users_exposed`.

Why: auth.users holds every user's email, phone and login metadata, and a view over it in the public schema publishes that list to anyone with your anon key.

Keep `auth.users` private. If your app needs public profile data, create a `public.profiles` table with only the columns you want to share, enable RLS on it, and fill it with a trigger.

Bad:

```sql
create view public.members as select id, email from auth.users;
```

Good:

```sql
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text
);
alter table public.profiles enable row level security;
create policy "Profiles are readable by signed-in users" on public.profiles
  for select to authenticated using (true);
```

The good version publishes only the columns you choose, from a table protected by RLS (reading every profile is intended here, so this is reported only as low).

## Functions

### function_search_path_mutable

**SECURITY DEFINER function without a fixed search_path.** Severity: medium. splinter: `0011_function_search_path_mutable`.

Severity detail: Medium like Supabase's Security Advisor (WARN): it is a hardening gap that needs another mistake to exploit, so hooks warn instead of blocking.

Why: A SECURITY DEFINER function runs with its owner's (admin) rights, and without a fixed search_path a caller can trick it into running their own look-alike tables or functions with those rights.

Add `set search_path = ''` to the function definition and write fully qualified names inside it (`public.profiles`, `auth.uid()`). Supabase's Security Advisor flags every function with a mutable search_path as a warning; this checker only reports SECURITY DEFINER functions, where a hijack runs with admin rights.

Bad:

```sql
create function public.handle_new_user() returns trigger
language plpgsql security definer as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
```

Good:

```sql
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;
```

### dynamic_sql_injection

**Dynamic SQL executes caller input.** Severity: high.

Severity detail: high when a text argument clearly reaches EXECUTE in an API-exposed schema, including through a dangerous helper in the same project; medium when the source or schema exposure is uncertain. For overloaded helpers, every matching function must execute unsafe input for a high finding. An unqualified call with SET search_path FROM CURRENT or TO DEFAULT is at most medium.

Why: This function runs caller-controlled text as SQL, so input can read rows the caller should not see or change data.

PL/pgSQL can build a SQL string and run it with EXECUTE, RETURN QUERY EXECUTE, or OPEN ... FOR EXECUTE. Values must be passed separately with USING. Table and column names must be quoted with format %I, or better, chosen from fixed allowed strings. Concatenating text arguments, or using format %s for them, lets the caller change the SQL itself.

Bad:

```sql
create function public.find_notes(p_title text) returns setof public.notes
language plpgsql security definer set search_path = '' as $$
begin
  return query execute 'select * from public.notes where title = ''' || p_title || '''';
end;
$$;
```

Good:

```sql
create function public.find_notes(p_title text) returns setof public.notes
language plpgsql security definer set search_path = '' as $$
begin
  return query execute 'select * from public.notes where title = $1' using p_title;
end;
$$;
```

Use USING for values. Use format %I only for table or column names, and prefer choosing sort fragments from fixed allowed strings.

## Destructive SQL

### drop_table

**DROP TABLE.** Severity: high.

Why: Dropping a table deletes all of its rows permanently, and an already-deployed app that still uses the table will start failing.

Migrations run against your real (production) database. If the table really must go, back it up first and get explicit confirmation. A safer pattern is to rename it, ship the app change, and drop it later.

Bad:

```sql
drop table public.orders;
```

Good:

```sql
alter table public.orders rename to orders_deprecated;
```

Rename first, ship the app change, and drop in a later migration after a backup.

### drop_column

**DROP COLUMN.** Severity: high.

Why: Dropping a column permanently deletes that data for every row, and code that still reads the column breaks immediately.

Remove all uses of the column from your app first, deploy, and only then drop it in a later migration. Renaming it first (`..._deprecated`) is an easy, reversible step.

Bad:

```sql
alter table public.profiles drop column bio;
```

Good:

```sql
alter table public.profiles rename column bio to bio_deprecated;
```

### drop_schema

**DROP SCHEMA / DROP DATABASE.** Severity: high.

Why: Dropping a schema or database deletes every table, function and row inside it in one statement.

This is almost never what an app migration should do. If you are resetting a local database, use `supabase db reset` locally instead.

Bad:

```sql
drop schema public cascade;
```

Good:

```sql
-- Reset your local database instead: supabase db reset
```

### truncate

**TRUNCATE.** Severity: high.

Why: TRUNCATE instantly deletes every row in the table and cannot be undone without a backup.

If you need to remove test data, delete only the rows you mean with a WHERE clause, or do it in `supabase/seed.sql` for local development.

Bad:

```sql
truncate public.orders;
```

Good:

```sql
delete from public.orders where created_at < now() - interval '1 year';
```

### delete_without_where

**DELETE without WHERE.** Severity: high.

Why: A DELETE with no WHERE clause removes every row in the table.

Add a WHERE clause that selects exactly the rows you mean. If you truly want an empty table, back it up and get explicit confirmation first.

Bad:

```sql
delete from public.sessions;
```

Good:

```sql
delete from public.sessions where expires_at < now();
```

### update_without_where

**UPDATE without WHERE.** Severity: medium.

Severity detail: high when run directly against a database (psql or MCP); medium inside migration files, where backfills are common.

Why: An UPDATE with no WHERE clause overwrites the column in every row, and the old values are gone.

For backfills of a new column, `where new_column is null` makes the statement safe to re-run. For anything else, add a WHERE clause that selects exactly the rows you mean.

Bad:

```sql
update public.profiles set plan = 'free';
```

Good:

```sql
update public.profiles set plan = 'free' where plan is null;
```

## Keys and secrets

### service_role_key_exposed

**Supabase service_role / secret key exposed.** Severity: high.

Why: The service_role (or sb_secret_) key skips every RLS policy, so anyone who sees it can read, change and delete all of your data.

The checker decodes Supabase JWT keys and only reports keys whose `role` claim is `service_role` (or new-style `sb_secret_...` keys). The anon key (`role: anon`) and `sb_publishable_...` keys are meant to be public and are never reported. Keep the secret key in server-only environment variables and rotate it in the Supabase dashboard if it was ever committed or shipped to a browser.

Bad (`.env.local`):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://xyzcompany.supabase.co
NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY=sb_secret_EXAMPLEdoNotUseThisKey0000
```

Good (`.env.local`):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://xyzcompany.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sb_secret_EXAMPLEdoNotUseThisKey0000
```

JWT keys are decoded: only a `role` claim of `service_role` is reported. The anon key and `sb_publishable_...` keys are public by design and never reported.

### secret_in_public_env

**Secret stored in a browser-exposed environment variable.** Severity: high.

Why: Variables starting with NEXT_PUBLIC_, VITE_, EXPO_PUBLIC_, PUBLIC_ or REACT_APP_ are copied into the JavaScript sent to every visitor, so a secret stored there is public.

Rename the variable without the public prefix (for example `SUPABASE_SERVICE_ROLE_KEY`) and only read it in server code: API routes, server actions, or Supabase Edge Functions.

Bad (`.env.local`):

```dotenv
VITE_STRIPE_SECRET_KEY=sk_live_EXAMPLEdoNotUse000
```

Good (`.env.local`):

```dotenv
STRIPE_SECRET_KEY=sk_live_EXAMPLEdoNotUse000
```

### service_role_key_in_client

**Client-side code reads a server-only secret.** Severity: medium.

Why: Browser code cannot safely hold a secret key; this usually leads to someone "fixing" it by adding a NEXT_PUBLIC_/VITE_ prefix, which publishes the key.

Move the privileged call to the server (a route handler, server action or Edge Function) and call that from the browser. Use the anon/publishable key in the browser together with RLS.

Bad (`src/components/AdminPanel.tsx`):

```tsx
"use client";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
```

Good (`src/components/AdminPanel.tsx`):

```tsx
"use client";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
```

### env_file_not_gitignored

**Env file with secrets is not gitignored.** Severity: medium.

Why: An env file holding a secret key that is not in .gitignore will end up in your git history, where it stays even after you delete it.

Add the file to `.gitignore` (for example `.env*.local` or `.env`). If it was already committed, rotate the key.

Bad (`.env`):

```dotenv
SUPABASE_SERVICE_ROLE_KEY=sb_secret_EXAMPLEdoNotUseThisKey0000
```

Good (`.env`):

```dotenv
# Committed template: real values live in .env.local, which is gitignored
SUPABASE_SERVICE_ROLE_KEY=
```

## Agent shell commands (hooks only)

### remote_db_reset

**Resetting the linked (remote) database.** Severity: high.

Why: `supabase db reset --linked` (or `--db-url`) deletes every table and row in your hosted database and rebuilds it from migrations.

Agent hooks block this command. If the user really wants a remote reset, they should run it themselves after taking a backup. Local resets (`supabase db reset` without flags) are allowed.

Bad:

```bash
supabase db reset --linked
```

Good:

```bash
supabase db reset
```

### unsafe_db_push

**Pushing migrations with high-severity problems.** Severity: high.

Why: `supabase db push` applies your migrations to the live database, so a missing RLS or a destructive statement goes straight to production.

Agent hooks run the checker over `supabase/migrations` before `supabase db push` and block the push while high-severity findings remain. `--dry-run` is always allowed.

Bad:

```bash
supabase db push
```

Good:

```bash
supabase db push --dry-run
```

Blocked only while `supabase/migrations` contains high-severity findings. Fix them, then push.

### migration_file_deleted

**Deleting a migration file.** Severity: medium.

Why: If that migration already ran on your database, deleting the file makes your project history disagree with the real database, and later pushes or resets can break.

To undo a change that is already applied, write a new migration that reverses it. Deleting a migration that was never applied is fine; the hook asks for confirmation.

Bad:

```bash
rm supabase/migrations/20240102000000_todos.sql
```

Good:

```bash
supabase migration new revert_todos_change
```

The hook asks for confirmation instead of blocking: deleting a migration that never ran is fine.

## Parser

### sql_parse_error

**SQL could not be parsed.** Severity: low.

Why: The checker could not read this statement, so it was not checked.

The file is parsed with the real PostgreSQL parser (libpg_query). If the SQL is valid Postgres but still fails, please open an issue.

Bad:

```sql
create tabel public.items (id bigint primary key);
```

Good:

```sql
create table public.items (id bigint primary key);
alter table public.items enable row level security;
```

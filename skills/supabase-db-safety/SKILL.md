---
name: supabase-db-safety
description: Write safe Supabase/Postgres migrations, RLS policies, application-specific permission tests and key handling. Use when setting up guardrails or database CI, creating or changing tables, grants, policies, functions, views, migrations or Supabase keys, or responding to a supabase-guardrails hook block.
---

# Supabase database safety

The project uses supabase-guardrails. Its hooks check every SQL, migration and env file you write and every `supabase`/`psql` command you run. A block means nothing was written or run.

## When a hook blocks you

1. Read each finding: the rule id, the line, and the **Fix** block.
2. Apply the fix to your proposed content (the fix SQL uses the real table and column names).
3. Retry the same action right away. Do not ask the user first unless the fix needs a product decision (for example, who may read a table).
4. Never work around a block by disabling RLS, moving SQL to a shell command, or adding an ignore comment on your own.
5. If the user explicitly wants the exception (for example a planned `drop table`), add `-- guardrails-ignore <rule>: <reason>` on the line above and tell the user. A reason is required.

Explain a rule with `npx supabase-guardrails explain <rule>`.

## New table checklist

Create the file with `supabase migration new <name>`, then write all of this in that one migration:

```sql
create table public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);
alter table public.notes enable row level security;

create policy "Users can read their own notes" on public.notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can create their own notes" on public.notes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can update their own notes" on public.notes
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own notes" on public.notes
  for delete to authenticated using ((select auth.uid()) = user_id);

create index notes_user_id_idx on public.notes (user_id);
```

- Write `(select auth.uid())`, not bare `auth.uid()`: Postgres then evaluates it once per query instead of once per row.
- Add `to authenticated` so logged-out visitors are not even considered.
- Public read access (`using (true)` on `select`) is fine for truly public content only. Never for emails, phone numbers, or anything private.
- Team data: check membership, e.g. `using (exists (select 1 from public.team_members m where m.team_id = projects.team_id and m.user_id = (select auth.uid())))`, or a `security definer` helper in a private schema.
- Admin checks read `auth.jwt() -> 'app_metadata'`, never `user_metadata`.

## Changing existing data or schema

- Never edit an applied migration. Add a new one.
- Rename instead of dropping: `alter table public.old rename to old_deprecated;`. Drop it in a later release once nothing reads it.
- Data fixes always have a `where` clause. Run `select count(*) ... where ...` first and show the user the number.
- `supabase db push` and anything with `--linked` or `--db-url` touch the real database. Ask the user first.

## Functions and views

- `security definer` functions: add `set search_path = ''` and schema-qualify every table (`public.profiles`).
- Put them in a private schema when the app does not call them directly.
- Views in `public`: `create view ... with (security_invoker = true) as ...`. Never expose `auth.users` through a view; copy the shareable columns into `public.profiles` instead.

## Keys

| Key | Where it may go |
| --- | --- |
| anon / `sb_publishable_...` | Browser code, `NEXT_PUBLIC_*`, `VITE_*` |
| service_role / `sb_secret_...` | Server code only: route handlers, server actions, Edge Functions, CI secrets |

If a secret key was ever in browser code, a public env var, or git history, tell the user to rotate it in the Supabase dashboard.

## Before finishing

Run `npx supabase-guardrails check` and fix every high finding. If the user has a linked database, suggest `supabase db advisors --type security` too.

## Verify this application's permissions

Passing hooks or static checks does not verify access control. When adopting
guardrails or changing tables, grants or policies, add or update pgTAP tests for
the application's **own tables and access requirements**. Do not copy the demo
tests unchanged or treat the demo's passing results as evidence for this app.

1. Read the real migrations and product requirements. List which roles may
   SELECT, INSERT, UPDATE and DELETE each affected table: public, owner-only or
   team/shared. Ask the user about unclear requirements before designing tests.
   Existing policies alone do not establish the intended permissions.
2. Create tests under `supabase/tests/database/` (`.sql` or `.pg`). Check allowed
   owner/member operations and denied access by another user or tenant, forged
   ownership on INSERT/UPDATE, and anonymous access. Shared data needs a member
   and non-member; intentionally public reads must still succeed.
   For UPDATE/DELETE, assert affected row counts and stored values. RLS may
   silently affect zero rows: absence of an error does not prove an allowed write
   succeeded. For denied writes, verify the target data is unchanged.
3. Set up fixtures with privileged access if needed, then switch to
   `authenticated` or `anon` with appropriate JWT claims for assertions. Do not
   run assertions as postgres, a table owner or `service_role`. Use a transaction
   and rollback. Never weaken policies, disable RLS or add test-only grants.
4. Use an isolated, disposable local Supabase project with the application's real
   migrations and the CLI version pinned by CI. Run `supabase db start`, then
   `supabase test db`; stop that disposable project with `supabase stop --no-backup`.
   Never use hosted databases, production credentials, `--linked` or remote
   `--db-url` for these tests.
5. Install project instructions and CI with `npx supabase-guardrails init --ci --rules`
   (plain `init` also installs agent hooks). Inspect existing workflows: init
   preserves them rather than adding missing jobs. Ensure CI actually runs
   `supabase test db` and the static guardrail check.
6. Report tested tables/operations, results and gaps. If Docker, the local
   database or tests are unavailable, explicitly say permissions are unverified.
   Missing/skipped tests are not a pass. SQL-role tests do not verify JWT
   validation or application HTTP endpoints.

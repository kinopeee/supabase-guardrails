## Database safety (Supabase / Postgres)

These rules protect real user data. supabase-guardrails hooks enforce them: when a hook blocks an action, apply the fix it gives and retry.

1. Every new table in `public` (or any API-exposed schema) gets `alter table ... enable row level security;` in the same migration, plus policies for exactly the access the app needs.
2. Policies check ownership, e.g. `using ((select auth.uid()) = user_id)`. Never use `using (true)` or `with check (true)` for insert, update, delete or all. `auth.role() = 'authenticated'` is not an ownership check: anyone can sign up.
3. Never disable RLS to make data appear. Empty results mean a policy is missing: add one.
4. Never read `user_metadata` / `raw_user_meta_data` in policies (users can edit it). Use `app_metadata` or a roles table.
5. Change the schema only with new files in `supabase/migrations/` (`supabase migration new <name>`). Never edit or delete a migration that may already be applied; write a new one that reverses it.
6. No `DROP TABLE`, `DROP COLUMN`, `DROP SCHEMA`, `TRUNCATE`, or `DELETE`/`UPDATE` without `WHERE` unless the user explicitly asked for that data loss. Prefer renaming over dropping.
7. Do not run `supabase db reset --linked`, `supabase db push`, or destructive SQL against a remote database without the user's explicit confirmation.
8. The service_role key and `sb_secret_...` keys never go into browser code or into `NEXT_PUBLIC_`, `VITE_`, `EXPO_PUBLIC_`, `PUBLIC_` or `REACT_APP_` variables. Browser code uses the anon/publishable key and relies on RLS.
9. `security definer` functions include `set search_path = ''` and use fully qualified names. Views in `public` use `with (security_invoker = true)`.
10. Add a `-- guardrails-ignore <rule>: <reason>` comment only when the user approved that exact exception, and tell them you did.

Check your work with `npx supabase-guardrails check`.

### Application-specific permission tests

Passing hooks or static checks does not verify this application's access control.
When setting up guardrails, or changing tables, grants or RLS policies:

1. Read this application's migrations and access requirements. Identify public, owner-only and shared/team data, and allowed SELECT/INSERT/UPDATE/DELETE operations. Ask the user when requirements are unclear; do not infer intended access from existing policies alone.
2. Add or update pgTAP tests in `supabase/tests/database/` for these real tables and requirements. The guardrails demo is a reference, not a substitute for this application's tests.
3. Test allowed owner/member operations as well as denied cross-user/cross-tenant operations and ownership forgery. Use separate authenticated users and an anonymous visitor; keep intentionally public reads allowed. For UPDATE/DELETE, assert affected row counts and stored values: RLS can silently affect zero rows, so absence of an error does not prove success.
4. Run access assertions as `authenticated` or `anon` with appropriate JWT claims, not as postgres, a table owner or `service_role`. Privileged fixture setup is fine. Use transaction rollback; do not disable RLS, weaken policies or add test-only grants to pass.
5. Apply real migrations and run `supabase test db` against a disposable local Supabase database only, using the CLI version pinned by the project's CI. Do not use production credentials, `--linked` or a remote `--db-url` for these tests.
6. Ensure CI runs the static check and permission tests. `init --ci --rules` installs CI and these agent rules; existing workflow files are preserved and need manual comparison when upgrading.
7. Report what was tested, what passed and what remains unverified. If Docker, the local database or tests are unavailable, state that permissions were not verified. Missing or skipped tests are not proof of safety.

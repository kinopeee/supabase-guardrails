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
10. Dynamic SQL binds values with `EXECUTE ... USING`, quotes identifiers with `format('%I')`, and chooses sort fragments from fixed allowed strings.
11. Add a `-- guardrails-ignore <rule>: <reason>` comment only when the user approved that exact exception, and tell them you did.

Check your work with `npx supabase-guardrails check`.

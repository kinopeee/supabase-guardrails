import type { Severity } from "../types";

export type RuleCategory = "access-control" | "destructive" | "secrets" | "functions" | "commands" | "parser";

export interface RuleInfo {
  id: string;
  title: string;
  /** Highest severity this rule reports. Some occurrences are reported lower (see `severityNote`). */
  severity: Severity;
  severityNote?: string;
  category: RuleCategory;
  /** Matching Supabase splinter / Security Advisor lint, when one exists. */
  splinter?: string;
  /** One beginner-friendly sentence: why this is dangerous. */
  why: string;
  /** A slightly longer explanation used by `explain` and the docs. */
  details: string;
}

export const RULES: RuleInfo[] = [
  {
    id: "rls_disabled_in_public",
    title: "Table in an API-exposed schema without Row Level Security",
    severity: "high",
    category: "access-control",
    splinter: "0013_rls_disabled_in_public",
    why: "Supabase serves every table in the public schema over its REST API, and the anon key that unlocks that API is shipped inside your website, so without RLS anyone can read, change, or delete every row.",
    details:
      "Row Level Security (RLS) is the switch that makes Postgres check a policy for every row a user tries to read or write. In Supabase, tables in the `public` schema (and any other schema listed under `[api] schemas` in `supabase/config.toml`) are reachable from the browser. With RLS off, the only thing between the internet and your data is the anon key, which is public by design. Enable RLS in the same migration that creates the table, then add policies that describe who may do what.",
  },
  {
    id: "policy_exists_rls_disabled",
    title: "Policies were written but RLS is not enabled",
    severity: "high",
    category: "access-control",
    splinter: "0007_policy_exists_rls_disabled",
    why: "Policies do nothing until RLS is enabled on the table, so the rules you wrote are silently ignored and the table is wide open.",
    details:
      "`CREATE POLICY` only describes rules; `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` turns them on. This is an easy mistake because everything looks right when you read the migration.",
  },
  {
    id: "rls_enabled_no_policy",
    title: "RLS is enabled but the table has no policies",
    severity: "low",
    category: "access-control",
    splinter: "0008_rls_enabled_no_policy",
    why: "This is safe (nobody can use the table through the API), but your app will see empty results, and the tempting \"fix\" of disabling RLS would expose the table.",
    details:
      "With RLS on and no policies, every API request is denied. That is correct for tables only your server touches with the service role. If your app needs the data, add a policy instead of disabling RLS.",
  },
  {
    id: "rls_policy_always_true",
    title: "Policy that allows everything (USING (true) / WITH CHECK (true))",
    severity: "high",
    severityNote:
      "high for UPDATE/DELETE/ALL; medium for INSERT, and for SELECT on tables with personal-looking columns (email, phone, ...); low for other SELECT policies (public read is often intentional).",
    category: "access-control",
    splinter: "0024_rls_policy_always_true",
    why: "A policy whose condition is always true gives every user (and for `anon`/default roles, every visitor) the same power over every row, which is the same as having no RLS.",
    details:
      "`USING (true)` means \"this policy matches every row\". For SELECT that can be intentional (a public blog). For UPDATE, DELETE or ALL it lets any visitor or any signed-up user modify or delete everyone's data. A permissive policy without a USING clause behaves the same way. Remember that anyone can sign up, so `TO authenticated` does not make a true-policy safe.",
  },
  {
    id: "rls_policy_missing_owner_check",
    title: "Write policy that never checks who the user is",
    severity: "medium",
    category: "access-control",
    why: "The policy only checks that someone is logged in (or nothing about the user at all), so any signed-up user can change or delete rows that belong to other people.",
    details:
      "Policies for UPDATE, DELETE and ALL should compare the row's owner to the current user, for example `(select auth.uid()) = user_id`. Checks like `auth.role() = 'authenticated'` or `auth.uid() is not null` only prove the user is signed in, and anyone can sign up. This is reported as medium because team-shared tables sometimes do this on purpose.",
  },
  {
    id: "rls_references_user_metadata",
    title: "Policy trusts user_metadata",
    severity: "high",
    category: "access-control",
    splinter: "0015_rls_references_user_metadata",
    why: "Users can edit their own user_metadata from the browser, so a policy that reads it (for example to check a role) can be bypassed by anyone.",
    details:
      "`auth.jwt() -> 'user_metadata'` and `auth.users.raw_user_meta_data` are writable by the user through `supabase.auth.updateUser()`. Store roles and permissions in `app_metadata` (only the server can change it) or in your own table protected by RLS.",
  },
  {
    id: "security_definer_view",
    title: "View in an exposed schema that bypasses RLS",
    severity: "high",
    severityNote: "high when the view reads a table protected by RLS; medium otherwise.",
    category: "access-control",
    splinter: "0010_security_definer_view",
    why: "Views run with the permissions of their owner (usually an admin), so a view in the public schema can hand every row of an RLS-protected table to any visitor.",
    details:
      "Since Postgres 15 you can create views with `WITH (security_invoker = true)` so they respect the RLS policies of the person querying them. Without it, the view ignores RLS on the tables it reads.",
  },
  {
    id: "auth_users_exposed",
    title: "View exposes auth.users to the API",
    severity: "high",
    category: "access-control",
    splinter: "0002_auth_users_exposed",
    why: "auth.users holds every user's email, phone and login metadata, and a view over it in the public schema publishes that list to anyone with your anon key.",
    details:
      "Keep `auth.users` private. If your app needs public profile data, create a `public.profiles` table with only the columns you want to share, enable RLS on it, and fill it with a trigger.",
  },
  {
    id: "function_search_path_mutable",
    title: "SECURITY DEFINER function without a fixed search_path",
    severity: "medium",
    severityNote: "Medium like Supabase's Security Advisor (WARN): it is a hardening gap that needs another mistake to exploit, so hooks warn instead of blocking.",
    category: "functions",
    splinter: "0011_function_search_path_mutable",
    why: "A SECURITY DEFINER function runs with its owner's (admin) rights, and without a fixed search_path a caller can trick it into running their own look-alike tables or functions with those rights.",
    details:
      "Add `set search_path = ''` to the function definition and write fully qualified names inside it (`public.profiles`, `auth.uid()`). Supabase's Security Advisor flags every function with a mutable search_path as a warning; this checker only reports SECURITY DEFINER functions, where a hijack runs with admin rights.",
  },
  {
    id: "dynamic_sql_injection",
    title: "Dynamic SQL executes caller input",
    severity: "high",
    severityNote: "high when a text argument clearly reaches EXECUTE in an API-exposed schema, including through a dangerous helper in the same project; medium when the source or schema exposure is uncertain. For overloaded helpers, every matching function must execute unsafe input for a high finding. An unqualified call with SET search_path FROM CURRENT or TO DEFAULT is at most medium.",
    category: "functions",
    why: "This function runs caller-controlled text as SQL, so input can read rows the caller should not see or change data.",
    details:
      "PL/pgSQL can build a SQL string and run it with EXECUTE, RETURN QUERY EXECUTE, or OPEN ... FOR EXECUTE. Values must be passed separately with USING. Table and column names must be quoted with format %I, or better, chosen from fixed allowed strings. Concatenating text arguments, or using format %s for them, lets the caller change the SQL itself.",
  },
  {
    id: "drop_table",
    title: "DROP TABLE",
    severity: "high",
    category: "destructive",
    why: "Dropping a table deletes all of its rows permanently, and an already-deployed app that still uses the table will start failing.",
    details:
      "Migrations run against your real (production) database. If the table really must go, back it up first and get explicit confirmation. A safer pattern is to rename it, ship the app change, and drop it later.",
  },
  {
    id: "drop_column",
    title: "DROP COLUMN",
    severity: "high",
    category: "destructive",
    why: "Dropping a column permanently deletes that data for every row, and code that still reads the column breaks immediately.",
    details:
      "Remove all uses of the column from your app first, deploy, and only then drop it in a later migration. Renaming it first (`..._deprecated`) is an easy, reversible step.",
  },
  {
    id: "drop_schema",
    title: "DROP SCHEMA / DROP DATABASE",
    severity: "high",
    category: "destructive",
    why: "Dropping a schema or database deletes every table, function and row inside it in one statement.",
    details: "This is almost never what an app migration should do. If you are resetting a local database, use `supabase db reset` locally instead.",
  },
  {
    id: "truncate",
    title: "TRUNCATE",
    severity: "high",
    category: "destructive",
    why: "TRUNCATE instantly deletes every row in the table and cannot be undone without a backup.",
    details: "If you need to remove test data, delete only the rows you mean with a WHERE clause, or do it in `supabase/seed.sql` for local development.",
  },
  {
    id: "delete_without_where",
    title: "DELETE without WHERE",
    severity: "high",
    category: "destructive",
    why: "A DELETE with no WHERE clause removes every row in the table.",
    details: "Add a WHERE clause that selects exactly the rows you mean. If you truly want an empty table, back it up and get explicit confirmation first.",
  },
  {
    id: "update_without_where",
    title: "UPDATE without WHERE",
    severity: "medium",
    severityNote: "high when run directly against a database (psql or MCP); medium inside migration files, where backfills are common.",
    category: "destructive",
    why: "An UPDATE with no WHERE clause overwrites the column in every row, and the old values are gone.",
    details: "For backfills of a new column, `where new_column is null` makes the statement safe to re-run. For anything else, add a WHERE clause that selects exactly the rows you mean.",
  },
  {
    id: "service_role_key_exposed",
    title: "Supabase service_role / secret key exposed",
    severity: "high",
    category: "secrets",
    why: "The service_role (or sb_secret_) key skips every RLS policy, so anyone who sees it can read, change and delete all of your data.",
    details:
      "The checker decodes Supabase JWT keys and only reports keys whose `role` claim is `service_role` (or new-style `sb_secret_...` keys). The anon key (`role: anon`) and `sb_publishable_...` keys are meant to be public and are never reported. Keep the secret key in server-only environment variables and rotate it in the Supabase dashboard if it was ever committed or shipped to a browser.",
  },
  {
    id: "secret_in_public_env",
    title: "Secret stored in a browser-exposed environment variable",
    severity: "high",
    category: "secrets",
    why: "Variables starting with NEXT_PUBLIC_, VITE_, EXPO_PUBLIC_, PUBLIC_ or REACT_APP_ are copied into the JavaScript sent to every visitor, so a secret stored there is public.",
    details:
      "Rename the variable without the public prefix (for example `SUPABASE_SERVICE_ROLE_KEY`) and only read it in server code: API routes, server actions, or Supabase Edge Functions.",
  },
  {
    id: "service_role_key_in_client",
    title: "Client-side code reads a server-only secret",
    severity: "medium",
    category: "secrets",
    why: "Browser code cannot safely hold a secret key; this usually leads to someone \"fixing\" it by adding a NEXT_PUBLIC_/VITE_ prefix, which publishes the key.",
    details:
      "Move the privileged call to the server (a route handler, server action or Edge Function) and call that from the browser. Use the anon/publishable key in the browser together with RLS.",
  },
  {
    id: "env_file_not_gitignored",
    title: "Env file with secrets is not gitignored",
    severity: "medium",
    category: "secrets",
    why: "An env file holding a secret key that is not in .gitignore will end up in your git history, where it stays even after you delete it.",
    details: "Add the file to `.gitignore` (for example `.env*.local` or `.env`). If it was already committed, rotate the key.",
  },
  {
    id: "remote_db_reset",
    title: "Resetting the linked (remote) database",
    severity: "high",
    category: "commands",
    why: "`supabase db reset --linked` (or `--db-url`) deletes every table and row in your hosted database and rebuilds it from migrations.",
    details: "Agent hooks block this command. If the user really wants a remote reset, they should run it themselves after taking a backup. Local resets (`supabase db reset` without flags) are allowed.",
  },
  {
    id: "unsafe_db_push",
    title: "Pushing migrations with high-severity problems",
    severity: "high",
    category: "commands",
    why: "`supabase db push` applies your migrations to the live database, so a missing RLS or a destructive statement goes straight to production.",
    details: "Agent hooks run the checker over `supabase/migrations` before `supabase db push` and block the push while high-severity findings remain. `--dry-run` is always allowed.",
  },
  {
    id: "migration_file_deleted",
    title: "Deleting a migration file",
    severity: "medium",
    category: "commands",
    why: "If that migration already ran on your database, deleting the file makes your project history disagree with the real database, and later pushes or resets can break.",
    details: "To undo a change that is already applied, write a new migration that reverses it. Deleting a migration that was never applied is fine; the hook asks for confirmation.",
  },
  {
    id: "sql_parse_error",
    title: "SQL could not be parsed",
    severity: "low",
    category: "parser",
    why: "The checker could not read this statement, so it was not checked.",
    details: "The file is parsed with the real PostgreSQL parser (libpg_query). If the SQL is valid Postgres but still fails, please open an issue.",
  },
];

export const RULES_BY_ID: Map<string, RuleInfo> = new Map(RULES.map((r) => [r.id, r]));

export function ruleInfo(id: string): RuleInfo {
  const info = RULES_BY_ID.get(id);
  if (!info) throw new Error(`Unknown rule: ${id}`);
  return info;
}

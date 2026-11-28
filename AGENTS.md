# Working on supabase-guardrails

## Repository development

These instructions apply only when changing the supabase-guardrails repository itself:

- `src/` is TypeScript. `dist/cli.cjs` is a committed esbuild bundle, so the agent plugins and the GitHub Action run without an install step. After changing `src/`, run `npm run build` and commit `dist/` too. CI fails if it is stale (`npm run check:dist`).
- Before committing, run `npm run typecheck && npm test`.
- Rules live in `src/rules/catalog.ts` (ID, severity, why, details), with examples in `src/rules/examples.ts`. `docs/rules.md` is generated: run `npm run docs` after changing either.
- Each finding needs a one-sentence `why` a beginner understands and a `fix` that can be pasted as-is.
- When unsure, report a lower severity: high blocks the agent, so it must mean a real problem. Align rule IDs with [splinter](https://github.com/supabase/splinter) when an equivalent lint exists.
- Hooks must fail open: an internal error allows the action and logs it. Keep hook calls well under 1 s.
- `test/fixtures/bad/` is intentionally insecure. Each violation ends with an `-- expect: <rule>:<severity>` marker (or `// expect:` / `# expect:`), and the tests require an exact match. This repository's own hooks will block an agent writing those files: that is expected. Ask the user before adding a `guardrails-ignore` comment, or edit the fixture by other means the user approves.
- `test/fixtures/real-world/` is vendored from supabase/supabase (Apache-2.0). Don't edit it, except to update `expected.json` with a triage note for every finding.
- Write docs in short, plain English, for people new to Postgres.

## Database safety (Supabase / Postgres)

These rules apply to `examples/` and any SQL you write here:

1. Every new table in `public` gets `alter table ... enable row level security;` in the same migration, plus policies for exactly the access the app needs.
2. Policies check ownership, e.g. `using ((select auth.uid()) = user_id)`. Never use `using (true)` for update, delete or all.
3. Never disable RLS to make data appear: add the missing policy.
4. Never put the service_role or `sb_secret_` key in browser code or in `NEXT_PUBLIC_`/`VITE_` variables.

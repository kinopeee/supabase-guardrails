# supabase-guardrails

Stop your AI coding agent from shipping a Supabase table without Row Level Security, deleting production data, or leaking the `service_role` key, and have it fix the problem itself.

- **Agent hooks** (Cursor, Claude Code and local Codex CLI) check supported file edits and SQL commands before the tool runs. A blocked call gives the agent a reason and a suggested fix.
- **A CLI** checks a project in about half a second. It runs the real PostgreSQL parser and needs no database or Docker.
- **A GitHub Action** fails pull requests on high-severity findings and annotates the lines.

All three use the same checker, so the agent, your terminal and CI never disagree.

> Not affiliated with Supabase. This complements Supabase's own Security Advisor; see [How it fits with Supabase's tools](#how-it-fits-with-supabases-tools).

## Quickstart

In your project (any folder with `supabase/migrations`, or plain `.sql` files):

```bash
npx supabase-guardrails check          # 1. see what's wrong today (no config needed)
npx supabase-guardrails init           # 2. add hooks, rules, CI and the vendored checker
# 3. Run the printed Next command to commit the hook files. Restart the agent.
```

`check` needs no config: it finds `supabase/config.toml`, the exposed schemas, and which code runs in the browser on its own. `init` only adds files:

- `.cursor/hooks.json`
- `.claude/settings.json`
- `.cursor/rules/supabase-db-safety.mdc`
- a section in `AGENTS.md` and `CLAUDE.md`
- `.github/workflows/supabase-guardrails.yml`
- `.supabase-guardrails/` with the checker the hooks run

The vendored checker is about 1.9 MB. Commit it. The checker then runs in a fresh clone without `npm install`. [Cursor Cloud Agents](docs/verification.md#confirmed-in-cursor-cloud-agents) ran the vendored checker and blocked unsafe writes. Codex cloud does not run local command hooks. Do not ignore `.supabase-guardrails/` in `.gitignore`. `init` runs `doctor` once and prints anything still missing. Right after `init`, files that still need a first commit are grouped into one `Next:` step. You can run `npx supabase-guardrails doctor` again later, or `node .supabase-guardrails/cli.cjs doctor` in a clone; there they are failures because the hook files should already be tracked.

Pick a subset with `--cursor`, `--claude`, `--rules` or `--ci`. Add `--codex` to install the local Codex hook. Running it again merges instead of overwriting. If you prefer a plugin, see [Install](#install).

Existing project with many findings? Run `npx supabase-guardrails baseline` once and only new problems will be reported.

## What it looks like

An agent writes this migration:

```sql
create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  title text not null
);
```

The write is blocked, and the agent is told exactly what to do:

```text
supabase/migrations/20240101000000_todos.sql:1  HIGH  rls_disabled_in_public
  Table public.todos is created in the API-exposed "public" schema without Row Level Security (RLS).
  Why: Supabase serves every table in the public schema over its REST API, and the anon key that unlocks
  that API is shipped inside your website, so without RLS anyone can read, change, or delete every row.
  Fix:
    -- Add right after the CREATE TABLE (same migration):
    alter table public.todos enable row level security;

    -- Each user can only see and change their own rows:
    create policy "Users can read their own todos" on public.todos
      for select to authenticated using ((select auth.uid()) = user_id);
    ...
```

The agent adds the SQL, retries, and the write goes through. This is a real Cursor session, recorded in [docs/verification.md](docs/verification.md). Replay it locally with `npm run demo`.

## What it catches

| Problem | Rule | Severity |
| --- | --- | --- |
| Table in `public` (or any API-exposed schema) without RLS | `rls_disabled_in_public` | high |
| Policies written, but RLS never enabled | `policy_exists_rls_disabled` | high |
| RLS enabled but no policies (app sees nothing; tempting to "fix" by disabling RLS) | `rls_enabled_no_policy` | low |
| `USING (true)` / `WITH CHECK (true)` on writes | `rls_policy_always_true` | high (SELECT: low/medium) |
| Write policy that only checks "is logged in" | `rls_policy_missing_owner_check` | medium |
| Policy trusts user-editable `user_metadata` | `rls_references_user_metadata` | high |
| View that bypasses RLS / exposes `auth.users` | `security_definer_view`, `auth_users_exposed` | high |
| `SECURITY DEFINER` function without `search_path` | `function_search_path_mutable` | medium |
| PL/pgSQL `EXECUTE` built from caller input | `dynamic_sql_injection` | high / medium |
| `DROP TABLE`, `DROP COLUMN`, `DROP SCHEMA`, `TRUNCATE` | `drop_table`, `drop_column`, `drop_schema`, `truncate` | high |
| `DELETE` / `UPDATE` without `WHERE` | `delete_without_where`, `update_without_where` | high / medium |
| `service_role` or `sb_secret_` key in code or in a `NEXT_PUBLIC_`/`VITE_` variable | `service_role_key_exposed`, `secret_in_public_env` | high |
| Browser code reading a server-only key; secret `.env` not gitignored | `service_role_key_in_client`, `env_file_not_gitignored` | medium |
| Agent runs `supabase db reset --linked`, `db push` with high findings, or deletes a migration | `remote_db_reset`, `unsafe_db_push`, `migration_file_deleted` | high / high / ask |

Each rule is explained for beginners, with a bad and a fixed example, in **[docs/rules.md](docs/rules.md)** (`npx supabase-guardrails explain <rule>` prints the same text). Rule IDs match [splinter](https://github.com/supabase/splinter), the lints behind Supabase's Security Advisor, wherever one exists.

What the severities mean:

- **high** is a real problem. Hooks block it and CI fails on it.
- **medium** is usually a mistake but sometimes intentional. The agent is told, nothing is blocked.
- **low** is information, for example "this policy makes every row public. Is that intended?"

When the checker is unsure, it warns rather than blocks.

Keys are decoded, not pattern-matched. A Supabase JWT is reported only when its `role` claim is `service_role`. The anon key and `sb_publishable_` keys are public by design and are never flagged.

## Install

### Cursor plugin

The plugin bundles the hooks, the agent rule, a skill (`supabase-db-safety`) and a `/guardrails-check` command. It needs Node.js 18+ on your machine.

- **From the marketplace:** open **Customize** in the Cursor sidebar, search for *supabase-guardrails*, and select **Install**.
- **For your team** (Teams/Enterprise): Dashboard, then **Plugins & MCPs**, then **Add Marketplace**, then **Import from Repo**, and paste this repository's URL.
- **Locally, before a release:** clone this repo into `~/.cursor/plugins/local/supabase-guardrails` and run **Developer: Reload Window**.

### Claude Code plugin

```text
/plugin marketplace add kinopeee/supabase-guardrails
/plugin install supabase-guardrails@supabase-guardrails
```

### Project hooks

```bash
npx supabase-guardrails init     # or: init --cursor, --claude, --rules, --ci
git add .supabase-guardrails .cursor .claude AGENTS.md CLAUDE.md
```

`init` copies the checker into `.supabase-guardrails/` and the hooks run it directly with Node. Commit that folder. The checker can then run without a plugin or `npm install` after cloning.

Use `--no-vendor` only when your setup always installs npm packages before agents start. That mode keeps the checker in `node_modules`, so it is not enough for cloud agents that skip the install step.

### Codex CLI

At the Git root of your app, run `node /path/to/supabase-guardrails/dist/cli.cjs init --codex`. Use the path to your clone of this repo. Commit `.codex/hooks.json` and `.supabase-guardrails/`. Plain `init` leaves Codex settings alone.

Trust the project, then open `/hooks` in Codex and review and trust the hook. Until then it does nothing. The [local hook](docs/hooks.md#codex-cli) checks `apply_patch`, shell commands and SQL in supported MCP calls. It can miss patches it cannot rebuild and file changes hidden inside scripts. It warns about migration deletion by default. Codex cloud orchestration does not run this command hook.

### CLI

```bash
npx supabase-guardrails check [paths...] [--format text|json|github] [--fail-on high|medium|low]
npx supabase-guardrails baseline          # accept today's findings, report only new ones
npx supabase-guardrails explain rls_disabled_in_public
npx supabase-guardrails rules
npx supabase-guardrails doctor           # check hook files, git tracking, the vendored checker and Node.js
```

Exit code 1 means findings at or above `--fail-on` (default `high`) remain.

### GitHub Actions

`init --ci` writes this workflow (see [docs/ci.md](docs/ci.md) for options):

```yaml
- uses: actions/checkout@v4
- uses: kinopeee/supabase-guardrails@v0      # fails on high findings, annotates the PR
```

Without the action: `npx --yes supabase-guardrails@0 check --format github`. The generated workflow also runs Supabase's own `supabase db advisors --type security --fail-on error` on a throwaway local database. That job is recommended, because it sees what a static check cannot.

## When a finding is intentional

- **Fix it.** Every finding includes SQL you can paste.
- **Ignore one line, with a reason.** Put the comment on the line above. A comment without a reason is rejected.

  ```sql
  -- guardrails-ignore rls_policy_always_true: product catalog is public on purpose
  create policy "Anyone can read products" on public.products for select using (true);
  ```

  Use `//` in code files and `#` in env files.
- **Baseline.** `npx supabase-guardrails baseline` writes `.supabase-guardrails-baseline.json`. Findings in it are hidden, even after lines move, and new ones are still reported. `check --no-baseline` shows everything.
- **Config** (optional). Add `supabase-guardrails.json` at the project root:

  ```json
  {
    "failOn": "high",
    "ignorePaths": ["supabase/migrations/2023*_legacy_*.sql"],
    "rules": { "update_without_where": "low", "rls_policy_missing_owner_check": "off" }
  }
  ```

Exposed schemas are read from `[api] schemas` in `supabase/config.toml`. If `[api] enabled = false`, API-exposure findings drop to low, except right before `supabase db push`.

## How it fits with Supabase's tools

This project is designed to run **alongside** Supabase's tools, not to replace them:

| Tool | When it runs | What it needs |
| --- | --- | --- |
| **supabase-guardrails** | While the agent writes a file or runs a command, and on every PR | Nothing: static, about 0.5 s |
| [Security Advisor / splinter](https://supabase.com/docs/guides/database/database-advisors) | Against a running database | A database (local or hosted) |
| `supabase db advisors --type security --fail-on error` | In CI, against a local database built from your migrations | Docker + Supabase CLI |
| [Supabase agent skills](https://github.com/supabase/agent-skills) | Guidance the agent reads before it writes | An agent that supports skills |
| [Supabase MCP server](https://github.com/supabase-community/supabase-mcp) | Lets the agent query and migrate your database | A database connection |

Use splinter or the advisors as the source of truth on a real database. Use supabase-guardrails to stop the mistake before it reaches one. When the agent calls the Supabase MCP `execute_sql` or `apply_migration` tools, the hooks check that SQL too.

What this project adds:

- **Write-time hooks.** The agent gets the reason and the fix in the same turn, before anything is saved or run.
- **The same answer every time.** A good model writes correct SQL most of the time. A hook checks every time it runs, and does not depend on the model getting it right.
- **No database needed.** The findings are explained for people who have never written a policy.
- **One checker** behind the hooks, the CLI and CI.
- **`service_role` vs `anon` key detection** by decoding the JWT `role` claim. Generic secret scanners can't tell the two apart.
- **Small, MIT-licensed, and no upsell.**

## What the hooks do not catch

The hooks are a fast first check, not the only one. They do not see:

- a file that a background shell command changes after the hook has run;
- a file changed by a script in Cursor or Codex CLI (Claude Code checks these after the command);
- SQL that a script sends to the database itself;
- changes made in the Supabase dashboard.

So also run the check in CI, and use Supabase's Security Advisor on the real database. [docs/hooks.md](docs/hooks.md#limits) has the details.

## Related tools

Several good projects tackle parts of this problem; pick what fits:

- [vibe-shield](https://github.com/avivgerz-hue/vibe-shield): a broad security scanner for AI-written Next.js/Supabase apps (routes, secrets, RLS), with a CLI and an MCP server.
- [supabase-rls-guard](https://github.com/House-lovers7/supabase-rls-guard): a static RLS linter for migrations, with SARIF output.
- The Airlock suite:
  - [airlock-migrate](https://github.com/mateuszingano/airlock-migrate), a migration CI gate.
  - [airlock-rls](https://github.com/mateuszingano/airlock-rls), which audits RLS by replaying migrations into PGlite or against a live database, with DAST.
  - [airlock-rls-mcp](https://github.com/mateuszingano/airlock-rls-mcp).
  - [supabase-rls-rules](https://github.com/mateuszingano/supabase-rls-rules).
- [destructive_command_guard](https://github.com/Dicklesworthstone/destructive_command_guard): a fast agent hook that blocks destructive shell and git commands across many agents.
- [squawk](https://github.com/sbdchd/squawk): a Postgres migration linter focused on locking and zero-downtime changes.
- [gitleaks](https://github.com/gitleaks/gitleaks): a general secret scanner for code and git history. It flags any Supabase JWT, while this project decodes the role to tell the anon key from `service_role`.

## Does it work? (verification)

[docs/verification.md](docs/verification.md) has the full details. In summary:

- **The live Cursor agent was blocked, then fixed it.**
  - A migration without RLS and with `USING (true)` on writes was denied. The agent applied the suggested SQL and the retry was allowed.
  - Also denied in the live session: `supabase db reset --linked`, `psql -c "delete from public.comments"`, and a heredoc that disabled RLS in a migration.
- **A live Claude Code session caught a file changed by `sed -i`.**
  - A command turned RLS off in a migration. The agent was told, with the SQL to paste, both when the command succeeded and when it failed.
  - A change made by a command running in the background was **not** caught: Claude Code runs the hook when such a command starts, not when it finishes.
- **Cursor Cloud Agents blocked both write-time paths tested.**
  - With the vendored checker, a migration file write and a Supabase MCP `apply_migration` call were denied with the same RLS finding and fix. MCP `execute_sql` uses the same hook path but was not separately called in that run.
- **The false-positive numbers.**
  - The good fixtures produce 0 high and 0 medium findings.
  - Across 20 example projects in the `supabase/supabase` repo, every high and medium finding was a true positive. The 3 highs are tables without RLS on an enabled API, which splinter also reports.
  - Shell commands are matched as text. In 224 logged hook calls while developing this project, 3 commands were stopped only because they mentioned a dangerous command in a test or script.
- **Fast, and fails open.**
  - In-process hook checks: p50 13 ms, p95 37 ms. A full hook call including Node startup: about 150 ms.
  - If the checker itself fails, the agent is allowed to continue and the error is logged.

## Documentation

- [docs/rules.md](docs/rules.md): every rule, why it matters, and bad and good examples.
- [docs/hooks.md](docs/hooks.md): how the agent hooks work in Cursor, Claude Code and Codex CLI, and how to debug them.
- [docs/ci.md](docs/ci.md): the GitHub Action, the npx usage and the Supabase advisors job.
- [docs/verification.md](docs/verification.md): how this was tested, with the measured results.

## Development

```bash
npm ci
npm run build        # bundles dist/cli.cjs (committed, so the plugin and action need no install step)
npm test             # unit, fixture, hook, CLI, plugin, docs and real-world tests
npm run demo         # replays the recorded Cursor session through the hooks
npm run measure      # false-positive check against supabase/supabase example projects (needs network)
npm run docs         # regenerates docs/rules.md from src/rules/
```

This repository has its own guardrails hooks enabled. An agent that edits `test/fixtures/bad/` on purpose will be blocked, which is the point. See [AGENTS.md](AGENTS.md).

## License

MIT. The example projects vendored under `test/fixtures/real-world/` are Apache-2.0, from [supabase/supabase](https://github.com/supabase/supabase); see their [NOTICE](test/fixtures/real-world/NOTICE.md).

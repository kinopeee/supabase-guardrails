# CI

CI does not depend on the plugin or the hooks. It runs the same checker against the repository.

## GitHub Action

```yaml
name: Supabase Guardrails
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  guardrails:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: kinopeee/supabase-guardrails@v0
        with:
          path: .            # directory to check (default: repository root)
          fail-on: high      # high | medium | low
          args: ""           # extra arguments, e.g. "--no-baseline" or specific paths
```

The action runs `check --format github`:

- each finding becomes an annotation on the PR diff, with the rule, the reason and the fix;
- a table of findings is written to the job summary;
- the job fails when findings at or above `fail-on` remain.

The action uses the committed `dist/cli.cjs`. It needs no install step or network, only the Node.js that GitHub's runners already have.

## Without the action

The same check works in any CI with Node 18+:

```bash
npx --yes supabase-guardrails@0 check --format github   # GitHub annotations
npx --yes supabase-guardrails@0 check --format json     # machine-readable
npx --yes supabase-guardrails@0 check                   # plain text, exit code 1 on high
```

## Recommended: Supabase's Security Advisor too

`npx supabase-guardrails init --ci` writes a workflow with a second job that runs Supabase's own advisors against a local database built from your migrations:

```yaml
  advisors:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
        with:
          version: latest
      - run: supabase db start
      - run: supabase db advisors --type security --fail-on error
```

The two checks complement each other:

- **Static check (this project).** Needs no database and runs in under a second. It explains each finding for beginners and catches destructive SQL and leaked keys.
- **Advisors ([splinter](https://github.com/supabase/splinter)).** Sees the real catalog: grants, functions created by extensions, objects created dynamically. These are things a static check cannot know.

Rule IDs are aligned (for example, `rls_disabled_in_public` is splinter `0013_rls_disabled_in_public`), so the two reports read the same. The generated job skips itself when the repository has no Supabase config (`config.toml`, `config.json` or `config.jsonc` under `supabase/`).

## This repository: demo safety and permission tests

The [Database safety workflow](../.github/workflows/database-tests.yml) runs on every
pull request and push to `main`, independently of agent hooks:

- **Demo migration safety** checks `examples/demo-app` with the committed checker.
  High findings fail the job, even if they appear in a baseline. Intentionally
  unsafe test fixtures are not part of this scan.
- **Demo database permissions** starts a throwaway local Supabase database,
  applies the demo's real migrations, and runs
  [pgTAP access tests](../examples/demo-app/supabase/tests/database/permissions.test.sql).
  A failed assertion makes the job fail. No hosted project, token, or CI secret
  is needed.

The tests use three users and an anonymous visitor. Only fixture setup uses the
database owner; access checks run as `authenticated` or `anon`, with a user ID
set for each authenticated user. Tests verify that the role cannot bypass RLS.
They do not add grants or replace the application's policies.

| Data | Intended access tested |
| --- | --- |
| Notifications | Only the owner can read or create them; another user cannot update or delete them |
| Direct messages | Sender and recipient can read; outsiders cannot; senders cannot impersonate someone else |
| Posts | Public read; owner-only writes, including protection against changing the owner |
| Comments and profiles | Another user cannot update them; the owner can |

Public posts are **not private data**. Do not copy a public-read policy onto
private data just to make a test pass. These tests cover the demo, not every
application that installs the guardrail.

To run the same checks locally, install Docker and
[Supabase CLI 2.72.7](https://github.com/supabase/cli/releases/tag/v2.72.7), then:

```bash
node dist/cli.cjs check examples/demo-app --no-baseline
cd examples/demo-app
supabase db start
supabase test db
supabase stop --no-backup
```

Use a disposable local database: `db start` applies migrations, and
`stop --no-backup` removes the local project's data. Test fixtures run inside a
transaction and are rolled back. If the database was already running when you
added migrations, apply them with `supabase migration up --local` before testing.
Do not pass `--linked` or a hosted database URL.

## Permission tests in your app

Installing an agent plugin protects supported agent actions. **It does not
install CI into your application or verify your application's permissions.**

1. Run `npx supabase-guardrails init --ci --rules` in your application's repository root.
   The generated workflow includes static checks, the Security Advisor and
   **Supabase permission tests** using CLI 3.4.0 (TOML/JSON/JSONC config support).
   Use the same CLI version locally; the demo above retains its tested v2 setup.
   Commit the workflow.
   The rules added to `AGENTS.md` and `CLAUDE.md` tell the agent to write tests
   for your own tables, ask about unclear access requirements, and report
   untested permissions. `--ci` alone installs only the workflow.
2. Decide which data is public, owner-only or shared with a team. Ask your agent
   to write pgTAP tests under `supabase/tests/database/`, using your **real
   migrations and access rules**. The demo tests above are a worked example, not
   a generic test you can copy unchanged.
3. Run `supabase db start` and `supabase test db` locally with Docker running.
   Fix incorrect permissions or test expectations; do not disable RLS or grant
   access just to turn a test green.
4. Open a pull request and check the job results. In GitHub branch protection,
   require the safety and permission checks if they must block merging. A
   workflow alone does not prevent a maintainer from merging a failed check.

If the package is not installed, a local clone also works:
`node /path/to/supabase-guardrails/dist/cli.cjs init --ci --rules`, run from your app root.
Existing workflow files are preserved by `init`; compare yours with the
[current template](../templates/github-workflow.yml) and add its `permissions`
job manually when upgrading. For a monorepo, adapt the paths and working
directory to the application's Supabase folder.

The Cursor plugin rule and the `supabase-db-safety` plugin skill carry these
permission-testing requirements too. They guide the agent; they do not create
tests or enforce coverage automatically. Update/reload installed plugins to get
the new instructions. For project rules, rerun `init --rules` to update the
managed sections of `AGENTS.md` and `CLAUDE.md` while keeping other instructions.
Existing Cursor rule files are preserved; compare them with the current plugin
rule when upgrading.

**No tests is not a pass.** In a project with a Supabase config, the generated
permission job fails with setup instructions when it finds no `.sql` or `.pg`
tests. Without a config it explicitly reports that permissions were not tested. The job can
check that tests exist and pass, but cannot prove you covered every private table.

You can give your agent this instruction (fill in your data-access requirements):

> Write pgTAP permission tests for our actual Supabase migrations. First confirm
> which tables are public, private or team-shared. Use at least two users, a third
> user outside any shared group, and an anonymous visitor. Seed fixtures as the
> database owner, then test as authenticated/anon roles with the correct auth.uid().
> Prove owners can perform intended operations, other users cannot read private
> rows or change/delete others' rows, and users cannot forge or change ownership.
> Check affected row counts and stored values, not just absence of errors.
> Use a disposable local DB and transaction rollback. Do not use service_role for
> access assertions, add test-only grants, or change policies to hide failures.

SQL role tests do not test JWT verification or your application's HTTP endpoints.
Keep application-level tests for those paths too.

## Adopting in an existing project

```bash
npx supabase-guardrails baseline
git add .supabase-guardrails-baseline.json
```

CI then fails only on new findings. To burn down the old ones, run `check --no-baseline` locally.

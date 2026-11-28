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

Rule IDs are aligned (for example, `rls_disabled_in_public` is splinter `0013_rls_disabled_in_public`), so the two reports read the same. The generated job skips itself when the repository has no `supabase/config.toml`.

## Adopting in an existing project

```bash
npx supabase-guardrails baseline
git add .supabase-guardrails-baseline.json
```

CI then fails only on new findings. To burn down the old ones, run `check --no-baseline` locally.

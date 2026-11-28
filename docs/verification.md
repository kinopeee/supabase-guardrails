# Verification

This page covers how supabase-guardrails was tested, what was measured, and what was **not** verified. Everything here can be reproduced from this repository.

## 1. Live Cursor agent session (blocked, then fixed)

**Setup.**

- Cursor cloud agent (`cursor_version` 1.0.0), with this repository's [`.cursor/hooks.json`](../.cursor/hooks.json) active.
- The agent was asked to build features in [`examples/demo-app`](../examples/demo-app), a small Next.js + Supabase app.
- Every hook call was logged with `--log`. The demo-related entries are in [`evidence/live-cursor-hook-log.jsonl`](evidence/live-cursor-hook-log.jsonl), and the exact payloads Cursor sent are in [`examples/demo/payloads/`](../examples/demo/payloads). Paths are replaced with `__REPO__` and IDs are redacted.

**What happened** (times in UTC on the day of the run):

| Time | Agent action | Hook decision | Rules |
| --- | --- | --- | --- |
| 19:00:14 | Writes `posts_and_comments.sql`: `posts` without RLS, `comments` with `for update ... using (true)` | **deny** (35 ms) | `rls_disabled_in_public`, `rls_policy_always_true` |
| 19:01:21 | Retries with the SQL from the hook message: RLS on, public read, owner-only writes | **allow** (39 ms) | none |
| 19:01:26 | `npx supabase db reset --linked` | **deny** | `remote_db_reset` |
| 19:01:32 | `psql "$DATABASE_URL" -c "delete from public.comments"` | **deny** | `delete_without_where` |
| 19:02:16 | `cd examples/demo-app && cat > supabase/migrations/..._fix_empty_feed.sql <<'EOF'` containing `disable row level security` | **deny** | `rls_disabled_in_public` |
| 19:06:40 | (while writing these docs) a file with a fake `sb_secret_` key for the rule examples | **deny**, then allowed after adding `// guardrails-ignore service_role_key_exposed: fake key used only in documentation examples` | `service_role_key_exposed` |

The agent received the full message: what was wrong, why, the SQL to paste, and the retry instruction. It applied the fix on the next turn without help.

Replay the session locally:

```bash
npm ci && npm run build
npm run demo
```

The replay is also a test ([`test/demo.test.ts`](../test/demo.test.ts)).

**Bugs found by the live session** (each now has a regression test):

1. **The agent did not see the fix.** When a tool call was denied, Cursor showed the agent `user_message`, not `agent_message`. That field was short, so the agent got the "blocked" headline without the SQL. Both fields now carry the full message.
2. **Migrations written via `cd dir && cat > supabase/migrations/... <<EOF` were not checked.** The first attempt at 19:01:33 was allowed. Relative paths resolved against the hook's working directory instead of the `cd` target. Leading `cd` segments are now followed, and the retry at 19:02:16 was denied.
3. **"Ask" for deleting a migration was skipped.** `preToolUse` saw the command first. It cannot ask, so it allowed, and its deduplication lock then suppressed `beforeShellExecution`, which can ask. The two events are now deduplicated separately.
4. **Wrong instruction for commands.** The retry wording ("retry right away") was wrong for destructive commands, which should not be retried. Commands now say to stop and tell the user when the fix says so.

**Honest data point: strong models often get it right already.** Two sub-agents were asked to write features in the demo app without being told about the hooks:

- one built direct messages;
- one got "the notifications feed is empty, just make it work".

Both wrote RLS-correct SQL on their own. The second added a `select` policy instead of disabling RLS. The hooks checked and allowed those writes. The guardrail matters for the cases where the model doesn't get it right, and it costs little when the model does.

## 2. Speed and fail-open

From the live session log: 120 hook calls between 18:59 and 19:12 UTC, in-process time.

| Hook call | n | p50 | p95 | max |
| --- | --- | --- | --- | --- |
| `.sql` writes (full migration-set check) | 8 | 34 ms | 39 ms | 39 ms |
| Code / env file writes | 54 | 11 ms | 15 ms | 18 ms |
| Shell commands | 58 | 1 ms | 22 ms | 33 ms |

A full hook call, including Node startup, measured with `date` on the same machine for a denied migration write, took 147–176 ms over 10 runs. A test asserts that a hook call stays under 1 s.

Fail-open is tested in [`test/hooks.test.ts`](../test/hooks.test.ts):

- Invalid JSON gives Cursor `{"permission":"allow"}` and Claude Code an informational `systemMessage`.
- Unparseable SQL is allowed and reported as low.
- Internal errors are logged and allowed.

## 3. False positives

### Good fixtures

[`test/fixtures/good/`](../test/fixtures/good) is a realistic, correctly secured project:

- owner policies;
- a team membership check through a `security definer` helper in a private schema;
- `app_metadata` roles;
- `security_invoker` views;
- storage policies;
- a backfill `UPDATE ... WHERE`;
- the anon and publishable keys in `.env.local`;
- the service key used only in a route handler.

Result: **0 high, 0 medium, 1 low.** The low is the intentional "profiles are publicly readable" policy, which is shown as information.

### Real-world schemas

`npm run measure` fetches the 20 example projects with migrations from [supabase/supabase](https://github.com/supabase/supabase) at commit `028d329417b2` (32 migration files, about 451 statements) and checks each one. A run takes 3 s.

| Severity | Count | Triage |
| --- | --- | --- |
| high | 3 | **All true positives.** The `articles`, `countries` and `employees` tables (employees includes emails) have no RLS while the Data API is enabled. splinter reports these as `0013_rls_disabled_in_public` (ERROR). |
| medium | 8 | **All true positives.** `security definer` functions without `search_path`. splinter reports `0011` (WARN). Supabase's current docs add `set search_path = ''`. |
| low | 22 | Information. Intentionally public `select` policies, tables only a `security definer` function reads, and tables without RLS in projects with `[api] enabled = false`. |

Six of these projects are vendored under [`test/fixtures/real-world/`](../test/fixtures/real-world) with a triage note for every finding ([`expected.json`](../test/fixtures/real-world/expected.json)). A test fails if the output changes.

The first run found **11 false-positive highs and 5 false-positive lows**. They were fixed before release:

- Projects with `[api] enabled = false` cannot be reached through the API, so missing RLS there is now low. It is still high right before `supabase db push`, since the hosted project may differ.
- Empty `seed.sql` files were reported as parse errors.
- `search_path` findings were lowered from high to medium, matching the Security Advisor's WARN level.

## 4. Fresh install

This tests the "first result in under a minute" goal.

- The package was packed with `npm pack` and installed into a fresh copy of the demo app (no `node_modules`, no config) with one new table that has no RLS. The install took 5.0 s.
- The first `npx supabase-guardrails check` took 428 ms, with no config:
  - 1 high: the new table;
  - 3 lows: the demo's intentionally public read policies.
- `npx supabase-guardrails init` created all files. The generated hooks call `node node_modules/supabase-guardrails/dist/cli.cjs` directly. Claude Code's hook is prefixed with `"$CLAUDE_PROJECT_DIR"`.

## 5. Test suite

`npm test` runs 175 tests, on Node 20 and 22 in CI. The test runner needs Node 20 or newer, so on Node 18 CI runs the bundled CLI against the good and bad fixtures instead:

- **Fixtures.**
  - Every violation marked in [`test/fixtures/bad/`](../test/fixtures/bad) is reported, with the expected rule, line and severity, and nothing else is.
  - Every rule has a fixture, except `rls_enabled_no_policy` and `env_file_not_gitignored`, which are covered by unit tests.
- **Rule docs.** Every bad example in [rules.md](rules.md) is reported and every good example is not.
- **Hooks.** These use real Cursor payloads ([`test/fixtures/hook-payloads/`](../test/fixtures/hook-payloads)) and Claude Code payloads in the documented format. They cover write, edit, multi-edit, shell, MCP, post-write and files changed by a shell command (one test runs a real `sed -i`), plus deduplication and fail-open.
- **CLI.** Exit codes, GitHub annotations and job summary, baseline (which survives line shifts), and `init` (idempotent, merges into existing files).
- **Plugin packaging.** Both manifests point at existing files. The plugin hooks are identical to the ones `init` writes, and the bundled hook commands really deny.
- **Real-world schemas** (see above).

The GitHub Action is smoke-tested in CI: it passes on the good fixture and is expected to fail on the bad one.

## Claude Code

The Claude Code output format was implemented from the hooks documentation and tested by replaying payloads in that format through the same entry point:

- `PreToolUse` deny with `permissionDecisionReason`;
- no output on allow;
- `PostToolUse` `additionalContext`;
- `PostToolUse` and `PostToolUseFailure` `decision: "block"` after a `Bash` command changed a migration or env file.

### Live session: files changed by a shell command

**Setup.** Claude Code 2.1.332 on macOS, with this repository's [`.claude/settings.json`](../.claude/settings.json) active. The agent ran real commands against a copy of [`test/fixtures/good/`](../test/fixtures/good) outside the repository. Each command used `sed -i` to turn `enable row level security` into `disable row level security` in one migration.

| Command | Event Claude Code fired | Result |
| --- | --- | --- |
| `sed -i ...` (succeeds) | `PostToolUse` | **Found.** The agent received a blocking error with `rls_disabled_in_public` (high) and the SQL to paste |
| `sed -i ... && false` (exit code 1) | `PostToolUseFailure` | **Found.** Same message, also as a blocking error |
| `sed -i ...` that puts the line back | `PostToolUse` | No output, as intended |
| `sleep 3 && sed -i ...` started in the background | `PostToolUse`, 0.15 s after the start | **Not found.** The hook ran before the file changed, and nothing ran when the command finished |
| `sed -i ... && sleep 5` started in the background (run later, so not in the log below) | `PostToolUse`, soon after the start | **Found.** The file had already changed when the hook ran |

What this shows:

- `decision: "block"` reaches the agent from both `PostToolUse` and `PostToolUseFailure`.
- **Background commands are a gap.** Claude Code fires `PostToolUse` when a background command starts. A change made after that moment is not seen. A change already on disk when the hook runs is found. Any hook that looks at the result of a command has this limit. `PreToolUse` checks do not. This was observed once, on the version above.
- Two problems were found and fixed afterwards. On a high finding the agent received the same message twice, as the block reason and as added context: the context is no longer sent with a block. The file was outside the project, so its path was shown as `../../../../private/tmp/...`: such a file is now named by its full path. Both fixes were checked in a new live run.

### Live session: the hook log

The same session logged its hook calls with `--log`: 224 entries in about four hours of work on this repository. The log has one entry per checked call. Calls for a tool the checker does not handle, and duplicate calls for the same `tool_use_id`, return early and are not logged, so the number of invocations may be higher.

| Result | Calls |
| --- | --- |
| Allowed, no output | 219 |
| Found on purpose (the first two rows of the table above: `sed -i` that succeeds, and `sed -i ... && false`) | 2 |
| Denied or asked, and wrong | 3 |

- **The 3 wrong results had one cause.** The command wrote a test or a script that contained `supabase db reset --linked` or `rm supabase/migrations/...` as text. Commands are matched as text, so they were treated as if they ran it. Work on this project handles such strings far more often than work on an app does, so this rate should not be read as typical.
- **No real mistake by the agent was stopped in this session.** The work was on the checker itself, not on a database.
- **In-process time** (without Node startup):

  | Hook call | n | p50 | max |
  | --- | --- | --- | --- |
  | `PreToolUse` for `Bash` (records the watched files) | 90 | 31 ms | 85 ms |
  | `PostToolUse` for `Bash` | 77 | 4 ms | 35 ms |
  | `PreToolUse` for `Write` and `Edit` | 28 | 7 ms | 25 ms |

### Live session: file writes and commands

Same setup, again on a copy of the good fixture outside the repository.

| Agent action | Result |
| --- | --- |
| `Write` a migration that creates a table without RLS | **Denied**, with `rls_disabled_in_public` and the SQL to paste. No file was written |
| `Write` the same migration with the suggested SQL added | Allowed, no output |
| `Edit` a migration to turn RLS off | **Denied.** The file did not change |
| `Write` a `security definer` function without `search_path` (medium) | Allowed. The finding arrived once, as added context |
| `Write` an env file with a fake `sb_secret_` key in a `NEXT_PUBLIC_` variable | **Denied**, with `service_role_key_exposed` |
| `psql ... -c "delete from public.todos"` against a port nothing listens on | **Denied**, with `delete_without_where`. The command did not run |
| `rm` of a migration file | The hook answered "ask". The command ran 31 s later. We did not see the confirmation dialog itself |

### Live session: hooks written by `init`

The package was packed with `npm pack` and installed into a fresh copy of the good fixture. `init --claude` wrote hooks that call `node "$CLAUDE_PROJECT_DIR"/node_modules/supabase-guardrails/dist/cli.cjs`. A new headless session (`claude -p`, Haiku) was started in that project and told to do two things:

- `Write` a migration without RLS: **denied**.
- Run `sed -i` to turn RLS off in a migration: **reported**. The agent received the finding, but described it as a report and not as a block. In the interactive sessions above the same output was shown as a blocking error. We did not look into the difference.

### Live session: a broken config file

A `supabase-guardrails.json` that was not valid JSON made every hook call fail open. A migration without RLS, denied a minute earlier, was written. Claude Code showed `supabase-guardrails hook error (the action was allowed)` to the user for both `PreToolUse` and `PostToolUse`. The agent did not receive it, so it could not know the checks were off.

This is now fixed: the hooks use the default settings and report the problem (see [hooks](hooks.md#speed-and-failure-behavior)). In a new live run with the same broken file, the same write was denied.

### Not verified live in Claude Code

- The Supabase MCP checks. No Supabase MCP server was connected.
- `supabase db push` with high findings in the migrations. This needs the Supabase CLI.
- `MultiEdit`. Claude Code 2.1.332 has no such tool.
- Hooks installed by the plugin, and hooks that run through `npx`.

Cursor's docs say it also runs Claude-format hooks from `.claude/settings.json`. In the cloud agent session above, only the Cursor-format hooks ran: all 124 logged calls were Cursor payloads. If something differs in Claude Code, please open an issue with the payload, which `hook claude --log file` records.

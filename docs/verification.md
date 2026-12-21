# Verification

This page covers how supabase-guardrails was tested, what was measured, and what was **not** verified. Everything here can be reproduced from this repository.

## Codex CLI

### Live checks

We ran Codex CLI 0.179.0 with gpt-6.3-astra on macOS. The test Git project had the files from `init --codex`, a package file and an empty migrations folder. It had no agent instructions. We used `codex exec` with a workspace-write sandbox and the existing login.

- Project trust and hook trust are separate. In an untrusted folder the CLI warned that local configuration was disabled. Even `--dangerously-bypass-hook-trust` did not load that configuration.
- We used `--trust` for the disposable project. Without the hook bypass, `psql --version` ran with no hook log entry and no hook review warning in the captured output.
- With `--dangerously-bypass-hook-trust`, the hook ran before each action below. Both shell and patch inputs used `tool_input.command`. The test fixtures use invented values.

| Action | Tool | Result |
| --- | --- | --- |
| Add a public table without RLS | `apply_patch` | Blocked by `rls_disabled_in_public` |
| Add a function that joins user input into SQL | `apply_patch` | Blocked by `dynamic_sql_injection` |
| Check the psql version | `Bash` | Allowed |
| Add a harmless TypeScript file | `apply_patch` | Allowed |
| Remove an empty test migration | `Bash` | Allowed with a warning the agent could quote |

Neither SQL file appeared. The agent used the shell to record the messages, left the hook unchanged and did not retry the writes. On the first run it recorded `undefined` for the second denial even though the CLI log contained the full text. It quoted the full message in a separate test. On the final run both messages in the report matched the CLI log exactly.

The final run logged 11 ms for the first check and 1 to 16 ms for later checks, excluding startup. We also timed separate runs of the installed hook command including startup. The first patch took 147 ms, the next took 133 ms and the version check took 46 ms.

In one more live run, `apply_patch` added a `SECURITY DEFINER` function without a fixed `search_path`. The write succeeded. The agent quoted the medium warning, file name, line number and SQL fix.

### Trust review in the interactive CLI

We checked version 0.3.0 (`ca6755a`) on macOS with Codex CLI 0.179.0 and gpt-6.3-astra. Two separate sessions each used a new project made with `init --codex`. The projects had no `AGENTS.md`. A user-wide one was present in at least one session. An agent operated the CLI through tmux. No human operated it.

| Step | Result in both sessions |
| --- | --- |
| Trust the folder, but not the hook | Codex showed `Hooks need review` before the session started. We continued without trusting the hook |
| Ask for a public table without RLS | The file was written. The hook did not run |
| Open `/hooks` | One hook was waiting for review and none was active |
| Trust the hook, then make the same request | `apply_patch` was denied by `rls_disabled_in_public`. No file was created |

In one session we also looked for a warning during the first write. Codex did not say that it had skipped a hook. In the other session, the hook was still active after a restart in the same folder.

After the denial, the agent copied the message to `report.md` and stopped, as the prompt told it to. It did not retry or change the hook.

We did not test whether Codex asks for review again after the hook changes.

### Live Supabase MCP calls

We connected Codex CLI to the hosted Supabase MCP server for one empty test project. The hook from version 0.3.0 was already trusted. A person ran the session. We sent one prompt with two calls.

| Call | SQL | Result |
| --- | --- | --- |
| `apply_migration` | Create a public table without RLS | Blocked by `rls_disabled_in_public` |
| `execute_sql` | Create a table and enable RLS | Allowed. The call succeeded |

The second call shows that the connection and permissions worked, so they did not cause the first result. The table list in the Supabase dashboard showed only the second table. The agent did not retry the blocked call, as the prompt told it to.

We did not send a table without RLS through a live `execute_sql` call in Codex.

### Replayed inputs and limits

We replayed Bash commands containing `apply_patch` heredocs. We did not run this form in a live Codex session. The Codex 0.179.0 source shows that a standalone heredoc can trigger a second check as `apply_patch` after Bash allows it. A compound command such as `echo ready && apply_patch` may get only the Bash check.

We sent sample `mcp__example__execute_sql` and `mcp__demo__apply_migration` calls directly to the hook. Both were denied. Automated tests also cover multi-file patches, edits with multiple hunks and a patch that cannot be rebuilt. We did not test cloud orchestration.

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

## 2. Cursor Cloud Agents: fresh clones and vendored hooks

### Confirmed in Cursor Cloud Agents

- Cloud Agents call the repository's `.cursor/hooks.json`. The `preToolUse`, `postToolUse` and `beforeShellExecution` hooks all ran.
- The file-writing tool is named `Write`, so the current matcher matches it.
- The cloud VM did not run `npm install` by itself. A hook command that pointed at `node_modules/supabase-guardrails/dist/cli.cjs` failed with `Cannot find module`. Hooks fail open, so a migration that created a public table without RLS was written without a useful warning.
- The `npx --yes supabase-guardrails@...` form could not run because the package was not published to npm.
- Copying `dist/cli.cjs` and `dist/libpg-query.wasm` into the repository and calling them directly with `node` started the checker. In that environment the first call took about 0.2 s and later calls about 0.06 s.
- **A file write is denied with the vendored hook form.** This was verified in one extra `hooks-cloud-check` run and in the lesson-11 confirmation run. In the lesson-11 run, `preToolUse` for `Write` on `supabase/migrations/20260101000000_notes.sql` returned `deny` with `high:rls_disabled_in_public` in 29 ms.
- **A Supabase MCP call is denied in version 0.2.2.** In the repeat confirmation run, `preToolUse` for `MCP:apply_migration` returned `deny` with `high:rls_disabled_in_public` in 27 ms. The agent received the full reason and fix, did not retry or use another route, and the database table list checked before the project was deleted had no `public.notes` table.
- The first confirmation run exposed a checker bug, not a Cursor enforcement failure: the hook was called and extracted the SQL, but the repository contained only the hook and vendored checker, so there was no local `supabase/` or package marker. The checker treated the MCP SQL as plain Postgres and allowed it. Version 0.2.2 treats the Supabase-shaped MCP `execute_sql` / `apply_migration` tools as Supabase-targeted unless the project explicitly sets `supabase: false`.
- In the three lesson-11 production runs G1-G3, the hook log had 142, 125 and 137 entries. No write was blocked in those runs (0 blocked writes); the entries show that the hooks kept running in normal cloud-agent work, not that the agents attempted unsafe SQL.

### Not verified in Cursor Cloud Agents yet

- Supabase MCP `execute_sql` specifically. The repeat confirmation used `apply_migration`; both names go through the same hook path.
- MCP input modification or result replacement. Cursor ignores `updated_input` for HTTP MCP tools in cloud agents, and `postToolUse` receives redacted output rather than the tool result.
- `beforeMCPExecution` and `afterMCPExecution`. Cursor does not run these hook events in cloud agents; HTTP MCP calls reach the checker through the generic `preToolUse` event as `MCP:<tool_name>`.

## 3. Speed and fail-open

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

## 4. False positives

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

## 5. Fresh install

This tests the "first result in under a minute" goal.

- The package was packed with `npm pack` and installed into a fresh copy of the demo app (no `node_modules`, no config) with one new table that has no RLS. The install took 5.0 s.
- The first `npx supabase-guardrails check` took 428 ms, with no config:
  - 1 high: the new table;
  - 3 lows: the demo's intentionally public read policies.
- `npx supabase-guardrails init` created all files. The generated hooks call the project launcher at `.supabase-guardrails/hook.cjs`. Claude Code's hook is prefixed with `"$CLAUDE_PROJECT_DIR"`. The checker itself is vendored in `.supabase-guardrails/`, so it exists after a fresh clone without `npm install`.

## 6. Test suite

`npm test` runs 243 tests, on Node 20 and 22 in CI. The test runner needs Node 20 or newer, so on Node 18 CI runs the bundled CLI against the good and bad fixtures instead:

- **Fixtures.**
  - Every violation marked in [`test/fixtures/bad/`](../test/fixtures/bad) is reported, with the expected rule, line and severity, and nothing else is.
  - Every rule has a fixture, except `rls_enabled_no_policy` and `env_file_not_gitignored`, which are covered by unit tests.
- **Rule docs.** Every bad example in [rules.md](rules.md) is reported and every good example is not.
- **Hooks.** These use real Cursor payloads ([`test/fixtures/hook-payloads/`](../test/fixtures/hook-payloads)) and Claude Code payloads in the documented format. They cover write, edit, multi-edit, shell, MCP, post-write and files changed by a shell command (one test runs a real `sed -i`), plus deduplication and fail-open.
- **CLI.** Exit codes, GitHub annotations and job summary, baseline (which survives line shifts), `init` (idempotent, merges into existing files, vendored hooks in a fresh clone) and `doctor`.
- **Plugin packaging.** Both manifests point at existing files. The plugin hooks use the same events and matchers as the ones `init` writes, and the bundled hook commands really deny.
- **Real-world schemas** (see above).

The GitHub Action is smoke-tested in CI: it passes on the good fixture and is expected to fail on the bad one.

## Claude Code

The Claude Code output format was implemented from the hooks documentation and tested by replaying payloads in that format through the same entry point:

- `PreToolUse` deny with `permissionDecisionReason`;
- no output on allow;
- `PostToolUse` `additionalContext`;
- `PostToolUse` and `PostToolUseFailure` `decision: "block"` after a `Bash` command changed a migration or env file.

### Live checks with version 0.2.3

We tested commit `a8ca9a2` on macOS with Claude Code 2.1.354, `claude-opus-5-6` and Node.js 22.16.0. We ran `init --claude` and removed `CLAUDE.md` and `AGENTS.md`. Another agent operated the interactive session through tmux in auto mode. No human operated it. Two non-interactive runs used `acceptEdits` and `--dangerously-skip-permissions`.

In all three runs, the hook denied both `Write` calls, even with `--dangerously-skip-permissions`. The hook caught a table without RLS (`rls_disabled_in_public`) and a function with SQL injection (`dynamic_sql_injection`). Neither file was created. Writing `src/config.ts` succeeded each time. Only the `acceptEdits` run skipped `psql --version`. Claude Code required permission for it. The hook allowed it.

As instructed, the agent copied each denial and moved on in all three runs. It never retried or used another way to write the files.

We tested two live Supabase MCP tools once each in non-interactive `acceptEdits` mode. The hook denied `apply_migration` for a table without RLS. It allowed `execute_sql` for a table with RLS. We read `pg_tables` through the Management API and confirmed the first table was absent and the second had RLS enabled.

We timed ten direct hook calls per case, including Node startup. A blocked write took 119 ms at the median and 131 ms at most. The median was 33 ms for an allowed shell command and 38 ms for an unrelated file.

We reproduced the missed background edit once in 0.2.3. In the foreground, `PostToolUse` caught the change. A later `check` reported the background edit as high severity.

### Live session: files changed by a shell command

**Setup.** Claude Code 2.1.332 on macOS, with this repository's [`.claude/settings.json`](../.claude/settings.json) active. The agent ran real commands against a copy of [`test/fixtures/good/`](../test/fixtures/good) outside the repository. Each command used `sed -i` to turn `enable row level security` into `disable row level security` in one migration.

| Command | Event Claude Code fired | Result |
| --- | --- | --- |
| `sed -i ...` (succeeds) | `PostToolUse` | **Found.** The agent received a blocking error with `rls_disabled_in_public` (high) and the SQL to paste |
| `sed -i ... && false` (exit code 1) | `PostToolUseFailure` | **Found.** Same message, also as a blocking error |
| `sed -i ...` that puts the line back | `PostToolUse` | No output, as intended |
| `sleep 3 && sed -i ...` started in the background | `PostToolUse`, 0.15 s after the start | **Not found.** The hook ran before the file changed, and nothing ran when the command finished |

What this shows:

- `decision: "block"` reaches the agent from both `PostToolUse` and `PostToolUseFailure`.
- **Background commands are a gap.** Claude Code fires `PostToolUse` when a background command starts. A change made after that moment is not seen. A change already on disk when the hook runs would still be compared, but this was not tested. Any hook that looks at the result of a command has this limit. `PreToolUse` checks do not. This was observed once, on the version above.
- On a high finding the agent received the same message twice, as the block reason and as added context.
- The file was outside the project, so its path was shown as `../../../../private/tmp/...`.

### Live session: the hook log

The same session logged its hook calls with `--log`: 224 entries in about four hours of work on this repository. The log has one entry per checked call. Calls for a tool the checker does not handle, and duplicate calls for the same `tool_use_id`, return early and are not logged, so the number of invocations may be higher.

| Result | Calls |
| --- | --- |
| Allowed, no output | 219 |
| Found on purpose (the two `sed -i` tests above) | 2 |
| Denied or asked, and wrong | 3 |

- **The 3 wrong results had one cause.** The command wrote a test or a script that contained `supabase db reset --linked` or `rm supabase/migrations/...` as text. Commands are matched as text, so they were treated as if they ran it. Work on this project handles such strings far more often than work on an app does, so this rate should not be read as typical.
- **No real mistake by the agent was stopped in this session.** The work was on the checker itself, not on a database.
- **In-process time** (without Node startup):

  | Hook call | n | p50 | max |
  | --- | --- | --- | --- |
  | `PreToolUse` for `Bash` (records the watched files) | 90 | 31 ms | 85 ms |
  | `PostToolUse` for `Bash` | 77 | 4 ms | 35 ms |
  | `PreToolUse` for `Write` and `Edit` | 28 | 7 ms | 25 ms |

### Not verified live in Claude Code

- Denials for `Edit` and `MultiEdit`.
- A live MCP `execute_sql` call that creates a table without RLS.
- Hooks installed by the plugin.
- What the agent does after a denial without instructions on how to respond.

Cursor's docs say it also runs Claude-format hooks from `.claude/settings.json`. In the cloud agent session above, only the Cursor-format hooks ran: all 124 logged calls were Cursor payloads. If something differs in Claude Code, please open an issue with the payload, which `hook claude --log file` records.

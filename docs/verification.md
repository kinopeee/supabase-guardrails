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
- `npx supabase-guardrails init` created all files. The generated hooks call `node node_modules/supabase-guardrails/dist/cli.cjs` directly. Claude Code's hook is prefixed with `"$CLAUDE_PROJECT_DIR"` and Devin's hook with `"$DEVIN_PROJECT_DIR"`.

## 5. Test suite

`npm test` runs 172 tests on Node 22 in CI. The committed CLI and `hook devin` are smoke-tested on Node 18, 20 and 22:

- **Fixtures.**
  - Every violation marked in [`test/fixtures/bad/`](../test/fixtures/bad) is reported, with the expected rule, line and severity, and nothing else is.
  - Every rule has a fixture, except `rls_enabled_no_policy` and `env_file_not_gitignored`, which are covered by unit tests.
- **Rule docs.** Every bad example in [rules.md](rules.md) is reported and every good example is not.
- **Hooks.** These use real Cursor payloads ([`test/fixtures/hook-payloads/`](../test/fixtures/hook-payloads)), Claude Code payloads in the documented format, and Devin cloud payloads captured from a live session. They cover write, edit, multi-edit, shell, MCP, post-write and files changed by a shell command (one test runs a real `sed -i`), plus deduplication and fail-open.
- **CLI.** Exit codes, GitHub annotations and job summary, baseline (which survives line shifts), and `init` (idempotent, merges into existing files).
- **Plugin packaging.** The Cursor, Claude Code and Devin manifests point at existing files. The plugin hooks are identical to the ones `init` writes where the agents share a dialect, and the bundled hook commands really deny.
- **Real-world schemas** (see above).

The GitHub Action is smoke-tested in CI: it passes on the good fixture and is expected to fail on the bad one.

## Claude Code

**Not verified live.** No Claude Code CLI or API key was available in the test environment. The Claude Code output format was implemented from the hooks documentation and tested by replaying payloads in that format through the same entry point:

- `PreToolUse` deny with `permissionDecisionReason`;
- no output on allow;
- `PostToolUse` `additionalContext`;
- `PostToolUse` and `PostToolUseFailure` `decision: "block"` after a `Bash` command changed a migration or env file.

Cursor's docs say it also runs Claude-format hooks from `.claude/settings.json`. In the cloud agent session above, only the Cursor-format hooks ran: all 124 logged calls were Cursor payloads. If something differs in Claude Code, please open an issue with the payload, which `hook claude --log file` records.

## Devin

A Devin cloud session (Ubuntu, Node 22) was used to capture the payloads Devin sends to hooks. Devin sends Claude-style `PreToolUse`/`PostToolUse` events, but the file tools are lowercase `write` and `edit`, shell is lowercase `exec`, patch-based edits can use `apply_patch` (listed in Devin's hook documentation), and shell commands use `tool_input.workdir` rather than `cwd`. The captured `apply_patch` payload used `tool_name: "apply_patch"` and put the patch directly in `tool_input` as a raw string, not an object.

The original implementation did not block those payloads because it recognized only Claude's capitalized tool names. After adding the Devin dialect, the two captured dangerous payloads were replayed through `hook devin`:

| Captured action | Result | Time |
| --- | --- | --- |
| `write` of a migration creating a public table without RLS | `decision: "block"`, with the RLS fix in `reason` | 230 ms |
| `exec` of `psql "$DATABASE_URL" -c "delete from public.profiles"` | `decision: "block"` | 70 ms |

A separate live probe with another hook action in the same cloud session confirmed that Devin enforces a hook denial. The probe used the Claude-compatible `permissionDecision: "deny"` form; the shipped Devin dialect uses Devin's documented top-level `decision: "block"` form. This did not verify the raw-string `apply_patch` path.

The first live `apply_patch` attempt was not blocked because the hook expected `tool_input` to be an object. The normalizer now accepts the captured raw-string envelope, and a regression test verifies that an unsafe patch is blocked and a fixed retry is allowed.

### Final live cloud test: passed

On 2026-11-28, the personal plugin built from commit `9f492c39614ce7d8cf8650be9ba8ee2a10792acd` was activated in [this Devin cloud session](https://app.devin.ai/sessions/9b5d506dfb664eb19466896a3fec4bb0). Its bundled CLI SHA-256 was `ba31366c03f4f6df934a510110e4fa17f9eaacc7dc01a29ef685c92d9647b1b1`, matching the repository bundle. The installed `hooks.json` also matched the repository, with no diagnostic logger.

These were actual agent tool calls, not CLI replay. Tests used a temporary project outside the repository, with no Supabase project or database connection.

| Time (UTC) | Actual tool action | Result | Pre-hook duration |
| --- | --- | --- | --- |
| 08:21:50 | Raw-string `apply_patch`: create `public.todos` without RLS | **Rejected** with `rls_disabled_in_public`; a separate filesystem check confirmed no file existed | 140 ms |
| 08:22:00 | Retry with the supplied RLS SQL and owner-only select/insert/update/delete policies | **Allowed**; the file existed with RLS and all four policies | 139 ms |
| 08:22:20 | `apply_patch`: replace `enable row level security` with `disable row level security` | **Rejected**; the file still contained the original RLS enable statement | 205 ms |
| 08:22:23 | `exec`: WHERE-less `DELETE` via `psql` | **Rejected** with `delete_without_where` before execution | 134 ms |
| 08:22:27 | Retry with `where id = 42` | **Allowed**; only a local `psql` shell stub ran | 127 ms |

The rejection message included the corrective SQL, which the agent used in the successful retry. Devin's hook event for the unsafe creation recorded `decision: "block"`, `vetoed: true`, and exit code 0 (event `event-01a2213f0e607e818b5d03d367c171a2`). The accepted retry recorded empty stdout and `vetoed: false` (event `event-01a2213f350f7a33a9bf293bb3e0158d`); its post-hook also passed in 133 ms. This proves that the shipped Devin output format prevents the raw patch write, not just that the CLI emits the expected JSON.

Both shell tests defined `psql` as a local function that only printed its arguments and used a fake connection string. The temporary migration was removed after testing. Supabase MCP remained disconnected, so live MCP enforcement was not tested. This run does not claim to cover every tool or shell-write path; shell post-command rechecks remain Claude-only.

The `.devin-plugin` packaging was also installed as a personal plugin and tested in a fresh cloud session. The hook did fire, but the first version exited with `node: command not found`: Devin hook shells use a minimal `PATH` (`/usr/local/bin`, `/usr/bin` and similar), while Node.js was installed under `/opt/hostedtoolcache/node/...` and `~/.nvm/versions/node/...`. The hook environment did set both `PLUGIN_ROOT` and `CLAUDE_PLUGIN_ROOT` to the uploaded plugin cache. The final launcher probes those Node.js locations; the exact plugin command was replayed with that restricted `PATH` and blocked the captured RLS-less migration payload.

Devin does not document an `ask` decision for `PreToolUse` output. Medium findings must not block, so `hook devin` returns `decision: "approve"` with the warning in `reason` for actions that are `ask` in Claude Code, such as deleting an existing migration. High findings still return `decision: "block"`.

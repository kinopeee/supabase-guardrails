# Agent hooks

The hooks run `supabase-guardrails hook cursor|claude|devin`. That command reads the hook JSON on stdin and checks what the agent is about to write or run. It answers in the format each agent expects. Devin uses `PreToolUse`/`PostToolUse` payloads with lowercase `write`/`edit`/`exec` tool names and its documented `decision = "block"` output. The rules and messages are the same as `check`.

## What is checked

| Agent action | Cursor event | Claude Code event | Devin event | Result on a high finding |
| --- | --- | --- | --- | --- |
| Write or edit a `.sql`, `.env*` or code file | `preToolUse` (`Write`) | `PreToolUse` (`Write`, `Edit`, `MultiEdit`) | `PreToolUse` (`write`, `edit`, `MultiEdit`) | write is denied |
| Same file after it was written | `postToolUse` | `PostToolUse` | `PostToolUse` | medium/low findings are added to the agent's context |
| Shell command (`supabase`, `psql`, `pgcli`, writes into `supabase/migrations`) | `beforeShellExecution` | `PreToolUse` (`Bash`) | `PreToolUse` (`exec`) | command is denied; deleting a migration asks |
| Supabase MCP `execute_sql` / `apply_migration` | `preToolUse` (`MCP:...`) | `PreToolUse` (`mcp__...`) | `PreToolUse` (`mcp__...`) | call is denied |

Details that keep false positives down:

- **Edits are checked as the full file after the edit**, together with the other migrations in `supabase/migrations`. A policy written in an earlier migration counts, and a table created in one migration and secured in the next does not fail.
- **Problems already in the project do not block unrelated edits.** Only findings in the file being written are reported.
- **Shell commands** are parsed for embedded SQL: quoted SQL (`psql -c "..."`, `supabase db query "..."`), heredocs (`psql <<EOF`), `-f file.sql`, and migrations written from the shell (`cat > supabase/migrations/x.sql <<EOF`). A leading `cd dir &&` is followed, so relative paths resolve the way the shell will run them.
  - `supabase db reset` (local) is allowed. `--linked` and `--db-url` are denied.
  - `supabase db push` is denied while the migrations contain high findings. `--dry-run` is always allowed.
- **Medium findings never block** with the default `failOn: "high"`. Neither does anything in `ignorePaths` or anything ignored with a reason.

## What the agent sees

When a write is denied, the agent receives:

- what was found and where;
- one sentence on why it matters;
- the SQL to paste;
- an instruction to apply the fix and retry, or, for commands, to stop and tell the user.

It is also told not to disable RLS or add an ignore comment unless the user has confirmed. The exact text is in [the recorded session](evidence/live-cursor-hook-log.jsonl), and `npm run demo` replays it.

Cursor's hook output has two message fields, `user_message` and `agent_message`. In Cursor's cloud agents, we observed that the agent receives `user_message` when a tool call is denied. Both fields therefore carry the full message.

## Speed and failure behavior

- A hook call takes about 150 ms including Node startup. The check itself runs in 13 ms at p50 (see [verification](verification.md)).
  - Installing the package locally (`npm i -D supabase-guardrails`) and re-running `init` makes hooks call `node node_modules/...` directly, which skips the `npx` lookup.
- **Fails open.** If the checker crashes or receives input it does not understand, it allows the action and logs the error.
  - Cursor gets `{"permission":"allow"}`. Claude Code gets an informational `systemMessage`.
  - SQL that cannot be parsed is reported as low and does not block.
- **Deduplication.** Cursor also runs Claude Code hooks from `.claude/settings.json`, so one tool call can reach the checker twice. The first call for a `tool_use_id` does the work and the other returns immediately.
  - `beforeShellExecution` is deduplicated separately, because it is the only Cursor event that can ask the user for confirmation.
  - Lock files live in `$SUPABASE_GUARDRAILS_STATE_DIR`, which defaults to `<tmp>/supabase-guardrails-hooks`, and expire after two minutes.

## Debugging

Add `--log <file>` to the hook command to append one JSON line per call: event, tool, target, decision, rules and duration. This repository does that in [`.cursor/hooks.json`](../.cursor/hooks.json).

Replay a payload by hand:

```bash
npx supabase-guardrails hook cursor < payload.json
```

[`test/fixtures/hook-payloads/`](../test/fixtures/hook-payloads) contains real Cursor payloads for every event.

Things we ran into while testing:

- **Restart after changing hooks.** Cursor's docs say `hooks.json` reloads automatically. In a cloud agent session we observed the old configuration staying active until a new session started.
- **Working directory.**
  - Project hooks run from the project root. Cursor plugin hooks run from the plugin's install directory.
  - The checker always resolves files from the payload's `workspace_roots`, then `DEVIN_PROJECT_DIR` / `CURSOR_PROJECT_DIR` / `CLAUDE_PROJECT_DIR`, so both work.
  - Claude Code project hooks generated by `init` use `"$CLAUDE_PROJECT_DIR"` so they also work from a subdirectory.
- **"ask" in Cursor** only works in `beforeShellExecution`. `preToolUse` supports allow and deny only, so file writes are either allowed or denied.

## Claude Code specifics

- Denials use `hookSpecificOutput.permissionDecision = "deny"` with the full message in `permissionDecisionReason`.
- Allowed calls print nothing.
- `PostToolUse` returns `additionalContext` for medium and low findings.

The Claude Code integration was verified by replaying payloads in the documented format through the same code path (see [verification](verification.md#claude-code)). It was not run against a live Claude Code session.

## Devin specifics

- Devin's tool names are lowercase `write`, `edit` and `exec`; `MultiEdit` is capitalized. Patch-based edits use `apply_patch` when the client exposes that tool. The normalizer accepts those names as aliases for Claude's `Write`, `Edit` and `Bash` payloads.
- Devin passes the shell working directory as `tool_input.workdir`; `cwd` and `working_directory` are accepted too.
- Devin sets `DEVIN_PROJECT_DIR` for command hooks. Project hooks are written to `.devin/hooks.v1.json` by `supabase-guardrails init --devin` (included in plain `init`).
- The Devin plugin is `.devin-plugin/plugin.json` plus the root `hooks.json`. Its hook command uses `${PLUGIN_ROOT}/dist/cli.cjs`, so the plugin does not need an npm install step. Devin hook shells do not always include nvm or hosted-toolcache paths in `PATH`, so the launcher also probes those standard Node.js install locations.
- In a Devin cloud session, a repository containing `.claude-plugin/` is not automatically active just because it was cloned. Install the plugin from Customize → Plugins, or commit `.devin/hooks.v1.json` for project hooks in local Devin surfaces.
- Devin's documented hook output has `approve` and `block` but no `ask`. High findings use `block`; actions that would be `ask` in Claude Code (for example deleting a migration) use `approve` with the warning in `reason`, because medium findings must not block.

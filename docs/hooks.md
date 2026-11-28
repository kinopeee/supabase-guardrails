# Agent hooks

The hooks run `supabase-guardrails hook cursor|claude`. That command reads the hook JSON on stdin and checks what the agent is about to write or run. It answers in the format each agent expects. The rules and messages are the same as `check`.

## What is checked

| Agent action | Cursor event | Claude Code event | Result on a high finding |
| --- | --- | --- | --- |
| Write or edit a `.sql`, `.env*` or code file | `preToolUse` (`Write`) | `PreToolUse` (`Write`, `Edit`, `MultiEdit`) | write is denied |
| Same file after it was written | `postToolUse` | `PostToolUse` | medium/low findings are added to the agent's context |
| Shell command (`supabase`, `psql`, `pgcli`, writes into `supabase/migrations`) | `beforeShellExecution` | `PreToolUse` (`Bash`) | command is denied; deleting a migration asks |
| Migration or root `.env*` file changed by a shell command (`sed -i`, `python`, ...) | not checked | `PostToolUse` and `PostToolUseFailure` (`Bash`) | the agent is told to fix the file (`decision: "block"`) |
| Supabase MCP `execute_sql` / `apply_migration` | `preToolUse` (`MCP:...`) | `PreToolUse` (`mcp__...`) | call is denied |

Details that keep false positives down:

- **Edits are checked as the full file after the edit**, together with the other migrations in `supabase/migrations`. A policy written in an earlier migration counts, and a table created in one migration and secured in the next does not fail.
- **Problems already in the project do not block unrelated edits.** Only findings in the file being written are reported.
- **Shell commands** are parsed for embedded SQL: quoted SQL (`psql -c "..."`, `supabase db query "..."`), heredocs (`psql <<EOF`), `-f file.sql`, and migrations written from the shell (`cat > supabase/migrations/x.sql <<EOF`). A leading `cd dir &&` is followed, so relative paths resolve the way the shell will run them.
  - `supabase db reset` (local) is allowed. `--linked` and `--db-url` are denied.
  - `supabase db push` is denied while the migrations contain high findings. `--dry-run` is always allowed.
- **Medium findings never block** with the default `failOn: "high"`. Neither does anything in `ignorePaths` or anything ignored with a reason.

## Files changed by a shell command

A shell command can rewrite a file without the checker seeing the new content. For example:

```bash
sed -i 's/enable row level security/disable row level security/' supabase/migrations/20240101000000_init.sql
python3 scripts/set_env.py
```

The command text does not say what the file will contain afterwards. So in Claude Code the checker compares the files before and after the command:

1. **Before the command** (`PreToolUse` for `Bash`), it records the modification time and size of every watched file. The record is stored under the call's `tool_use_id`.
2. **After the command**, it looks at the same files again. Claude Code fires `PostToolUse` when the command succeeded and `PostToolUseFailure` when it exited with a non-zero code. Both run the same check, because a failed command such as `sed -i ... && false` has still changed the file. Only files whose time or size changed, and files that are new, are checked.
3. **On a high finding** it returns `decision: "block"` with the fix. Medium findings are added to the agent's context. Low findings are not reported.

Watched files:

- `supabase/migrations/*.sql`. The `supabase` folder is searched from the project root, from the current directory, and from the directory of a leading `cd dir &&`.
- `.env` and `.env.*` in the project root, and next to the `supabase` folder.

Good to know:

- **The change has already happened.** `PostToolUse` runs after the command, so it cannot undo the edit. `decision: "block"` tells Claude Code to stop and hand the message to the agent, which then fixes the file.
- **Problems that were already there are not reported.** A command that touches no watched file, such as `npm test`, produces no output.
- **A changed migration is checked together with the other migrations**, the same way a write is.
- **A deleted file is not reported here.** Deleting a migration is caught before the command runs.
- **A command that was denied gets no record**, because it never runs.
- **A command that needs confirmation does get a record.** If the user lets it run, the files are checked afterwards like any other command.
- **No `tool_use_id`, or no record, means no check.** The hook then prints nothing.
- The record is deleted when it is read. Records left behind by commands that never finished are removed after an hour.
- Recording costs one `stat` call per watched file, so it does not slow the hook down noticeably.

This is not set up for Cursor. Cursor's `postToolUse` can only add context, and Cursor's shell hook only runs for commands that match `supabase|psql|pgcli|migrations`.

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
  - The checker always resolves files from the payload's `workspace_roots`, then `CURSOR_PROJECT_DIR` / `CLAUDE_PROJECT_DIR`, so both work.
  - Claude Code project hooks generated by `init` use `"$CLAUDE_PROJECT_DIR"` so they also work from a subdirectory.
- **"ask" in Cursor** only works in `beforeShellExecution`. `preToolUse` supports allow and deny only, so file writes are either allowed or denied.

## Claude Code specifics

- Denials use `hookSpecificOutput.permissionDecision = "deny"` with the full message in `permissionDecisionReason`.
- Allowed calls print nothing.
- `PostToolUse` returns `additionalContext` for medium findings after a write or edit.
- `PostToolUse` and `PostToolUseFailure` for `Bash` re-check the files the command changed, and add `decision: "block"` on a high finding (see [Files changed by a shell command](#files-changed-by-a-shell-command)).
- `init` adds `Bash` to the `PostToolUse` matcher and adds a `PostToolUseFailure` hook for `Bash`. If your `.claude/settings.json` was written by an older version, run `init` again: the default matcher is updated, the missing event is added, and a matcher you edited yourself is left alone.

The Claude Code integration was verified by replaying payloads in the documented format through the same code path (see [verification](verification.md#claude-code)). It was not run against a live Claude Code session.

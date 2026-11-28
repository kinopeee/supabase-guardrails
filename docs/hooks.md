# Agent hooks

The hooks run `supabase-guardrails hook cursor|claude`. That command reads the hook JSON on stdin and checks what the agent is about to write or run. It answers in the format each agent expects. The rules and messages are the same as `check`.

## What is checked

| Agent action | Cursor event | Claude Code event | Result on a high finding |
| --- | --- | --- | --- |
| Write or edit a `.sql`, `.env*` or code file | `preToolUse` (`Write`) | `PreToolUse` (`Write`, `Edit`, `MultiEdit`) | write is denied |
| Same file after it was written | `postToolUse` | `PostToolUse` | medium findings are added to the agent's context |
| Shell command (`supabase`, `psql`, `pgcli`, writes into `supabase/migrations`) | `beforeShellExecution` | `PreToolUse` (`Bash`) | command is denied; deleting a migration asks |
| Migration or root `.env*` file changed by a shell command (`sed -i`, `python`, ...) | not checked | `PostToolUse` and `PostToolUseFailure` (`Bash`) | the agent is told to fix the file (`decision: "block"`) |
| Supabase MCP `execute_sql` / `apply_migration` | `preToolUse` (`MCP:...`) | `PreToolUse` (`mcp__...`) | call is denied |

Details that keep false positives down:

- **Edits are checked as the full file after the edit**, together with the other migrations in `supabase/migrations`. A policy written in an earlier migration counts, and a table created in one migration and secured in the next does not fail.
- **Problems already in the project do not block unrelated edits.** Only findings in the file being written are reported.
- **Shell commands** are parsed for embedded SQL: quoted SQL (`psql -c "..."`, `supabase db query "..."`), heredocs (`psql <<EOF`), `-f file.sql`, and migrations written from the shell (`cat > supabase/migrations/x.sql <<EOF`). A leading `cd dir &&` is followed, so relative paths resolve the way the shell will run them. A command that runs from a subfolder is checked with the rules of the project above it, including the schemas that project exposes in `supabase/config.toml`. `[api] enabled = false` does not lower these findings: the SQL may reach your hosted database, and the local file says nothing about that one. After `cd apps/api &&`, the `supabase-guardrails.json` of `apps/api` applies. A `cd` that comes after the database command does not count.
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

1. **Before the command** (`PreToolUse` for `Bash`), it records the modification time, size and a content hash of every watched file, and the findings that already exist in them. The record is stored under the call's `tool_use_id`.
2. **After the command**, it looks at the same files again. Claude Code fires `PostToolUse` when the command succeeded and `PostToolUseFailure` when it exited with a non-zero code. Both run the same check, because a failed command such as `sed -i ... && false` has still changed the file. If a file changed, is new, or was deleted, the files in that folder are checked again, and only findings that were not there before are reported.
3. **On a high finding** it returns `decision: "block"` with the fix. Medium findings are added to the agent's context. Low findings are not reported.

Watched files:

- `supabase/migrations/*.sql`. The `supabase` folder is searched in the project root and up to three folders below it (for example `apps/web/supabase`), from the shell's current directory, and from every directory the command enters with `cd`, `pushd` or `git -C`.
- `.env` and `.env.*` in those same directories, and next to the `supabase` folder.
- A directory without a `supabase` folder is watched too, so the first migration a command creates there is checked.
- After the command, the project is searched again for new `supabase` folders, so one that the command created by path is checked as well. Only its migrations are checked: env files next to it were not recorded before the command. The search visits at most 2000 folders. In a project with more, a folder that turns up only after the command may just have been out of reach before, so it is not treated as new.

Good to know:

- **The change has already happened.** `PostToolUse` runs after the command, so it cannot undo the edit. `decision: "block"` tells Claude Code to stop and hand the message to the agent, which then fixes the file. Finding the problem is certain. Fixing it is up to the agent.
- **A failed command is handled the same way.** In a live session, `decision: "block"` from `PostToolUseFailure` reached the agent as a blocking error, just like `PostToolUse`.
- **A new problem from any change made while the command ran is reported**, whoever made the change. A change that adds no problem is not reported. The checker compares the files before and after the command, and cannot tell who changed them. If you save a migration in your editor during a long command, or the agent runs two commands at the same time, the change is reported for that command too. The message therefore says "changed while the shell command ran".
- **Problems that were already there are not reported**, even in a file the command edited or renamed. A command that touches no watched file, such as `npm test`, produces no output.
- **A known problem that got worse is reported again.** For example, a view that runs with its owner's rights is a medium finding, and becomes high once a command enables RLS on the table it reads.
- **A changed migration is checked together with the other migrations.** If a command removes `enable row level security` from one migration, the table is reported even though it was created in another file.
- **Deleting a migration counts as a change.** If the deleted file was the one that enabled RLS, the table is reported.
- **A rewrite that keeps the time and size is still noticed**, because the content hash differs. Files over 512 KB are compared by time and size only.
- **A command started in the background is mostly not covered.** Claude Code fires `PostToolUse` when a background command starts, not when it finishes. Only a change that is already on disk at that moment is found. In a live session, `sed -i ... && sleep 5` was found, because the file changed before the hook ran. `sleep 3 && sed -i ...` was not: the hook ran 0.15 s after the start, when the file had not changed yet. This is true for any hook that looks at the result of a command, not only this one. `PreToolUse` checks are not affected.
- **A file outside the project is named by its full path.** Files inside it are shown relative to the project root.
- **A command that was denied gets no record**, because it never runs.
- **A command that needs confirmation does get a record.** If the user lets it run, the files are checked afterwards like any other command.
- **No `tool_use_id`, or no record, means no check.** The hook then prints nothing.
- The record is deleted when it is read. Records left behind by commands that never finished are removed after an hour.
- Recording runs the normal check on the watched files once before each command. That is the same cost as checking one migration write (see [verification](verification.md)).
- If the record cannot be written, the hook logs that to stderr and the command runs as usual.

This is not set up for Cursor. Cursor's `postToolUse` can only add context, and Cursor's shell hook only runs for commands that match `supabase|psql|pgcli|migrations`.

## Limits

A hook gives the same answer for the same input, every time. A model does not, however good it is. That is why the hooks are useful even when the agent usually writes correct SQL. But the hooks are not equally strict everywhere:

| What happens | How strict | Examples |
| --- | --- | --- |
| Stopped before it happens | Every time the hook runs. The agent's judgement is not involved. | File writes and edits, SQL inside a command, `supabase db reset --linked`, Supabase MCP calls |
| Found after it happened | Every time the hook runs and has a record from before the command, for changes already on disk when it runs. Fixing it is up to the agent. | A migration or env file changed by `sed -i` or a script (Claude Code only) |
| Not seen | Never found by the hooks. | See the list below |

"Every time the hook runs" has one exception, on purpose: the hooks [fail open](#speed-and-failure-behavior). What you see depends on what went wrong:

- **The checker crashes.** The action is allowed. Claude Code shows the error to the user as a system message. The agent does not receive it. Cursor only gets the error on stderr.
- **The record from before a command cannot be written.** The command runs, a message is written to stderr, and the check after the command is skipped.
- **The record is missing.** The check after the command is skipped and nothing is reported.

The hooks do not see:

- a file that a background command changes after the hook has run;
- SQL that a script sends to the database itself, for example a Node script that uses a Postgres client;
- changes made in the Supabase dashboard, or anything else that is not in your files;
- a `supabase` folder more than three folders below the project root, unless the shell is already in that project or the command names it with `cd`, `pushd` or `git -C`.

Because these gaps are known, they can be covered elsewhere. Run `supabase-guardrails check` in CI (see [ci.md](ci.md)) to catch files the hooks missed, and use Supabase's Security Advisor for the real database.

**False positives on command text.** Commands are matched as text. A command that only mentions a dangerous command is treated as if it ran it. For example, a script that writes a test file containing the words `supabase db reset --linked` is denied. This happened 3 times in 224 logged hook calls while developing this project, which handles such strings far more often than an app does. If it happens to you, write the file with the agent's file tool instead of the shell.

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
- **A broken `supabase-guardrails.json` does not switch the checks off.** A typo in that file would otherwise make every hook call fail open.
  - If the file is not valid JSON, the hooks use the default settings.
  - If one setting has the wrong type, for example `"failOn": "never"`, only that setting falls back to its default.
  - If a rule has a level that does not exist, for example `"hihg"`, that rule keeps its own severity.
  - Either way the problem is written to stderr, and Claude Code shows it to the user as a `systemMessage` on every hook call until the file is fixed.
  - `check` is stricter: for any of these problems it stops with exit code 2 and names the file and the setting, because you are there to fix it. A mistyped `failOn` would otherwise mean that nothing fails.
- **Deduplication.** Cursor also runs Claude Code hooks from `.claude/settings.json`, so one tool call can reach the checker twice. The first call for a `tool_use_id` does the work and the other returns immediately.
  - `beforeShellExecution` is deduplicated separately, because it is the only Cursor event that can ask the user for confirmation.
  - Lock files live in `$SUPABASE_GUARDRAILS_STATE_DIR`, which defaults to `<tmp>/supabase-guardrails-hooks-<uid>` (private to your user), and expire after two minutes.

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
- `PostToolUse` and `PostToolUseFailure` for `Bash` re-check the files the command changed (see [Files changed by a shell command](#files-changed-by-a-shell-command)). On a high finding they return `decision: "block"` with the message as `reason`, and no `additionalContext`: Claude Code hands both to the agent, so the message would arrive twice.
- `init` adds `Bash` to the `PostToolUse` matcher and adds a `PostToolUseFailure` hook for `Bash`. If your `.claude/settings.json` was written by an older version, run `init` again: the default matcher is updated, the missing event is added, and a matcher you edited yourself is left alone.

File writes, shell commands and the hooks that `init` writes were run in live Claude Code sessions (see [verification](verification.md#claude-code)). The MCP checks, `supabase db push` and the plugin were verified by replaying payloads in the documented format through the same code path, not in a live session.

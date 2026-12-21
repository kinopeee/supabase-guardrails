# Agent hooks

Project hooks run a small launcher at `.supabase-guardrails/hook.cjs`. It starts the vendored checker in `.supabase-guardrails/` with Node, or the copy in `node_modules` when the project uses `--no-vendor`. The checker reads the hook JSON on stdin and checks what the agent is about to write or run. It answers in the format each agent expects. The rules and messages are the same as `check`.

Commit `.supabase-guardrails/`. Cloud agents often clone the repository without running `npm install`, so the hook files and the vendored checker must both be in git.

## Codex CLI

Run `init --codex` at the Git root. Commit `.codex/hooks.json` and `.supabase-guardrails/`. Start Codex in a trusted project. Open `/hooks`, review the command and trust it. Repeat this after changing the hook. Until then, Codex skips it. `doctor` checks the files and cannot confirm trust.

For a single automated run, `codex exec --dangerously-bypass-hook-trust` skips hook review for **all enabled hooks**. Only use it after reviewing them yourself. It does not grant project trust. `--trust` saves project trust for future runs too.

The local command runs before the tool. It calls `hook.cjs hook codex` and reads the following inputs.

| Tool | Input | Check |
| --- | --- | --- |
| `Bash` | `tool_input.command` | The same shell checks as Claude Code before execution |
| `apply_patch` | Patch text in `tool_input.command` | Rebuild the files in memory and check proposed migrations together |
| `mcp__<server>__execute_sql` and `mcp__<server>__apply_migration` | `tool_input.query` | Treat SQL as Supabase SQL unless the project sets `supabase: false` |

Codex resolves relative paths from the working directory. It looks for project settings up to the nearest Git root and uses paths relative to that root for the baseline. It also recognizes a baseline generated from the folder of a nested app’s own configuration. Outside Git, the working directory is the root.

Codex checks a patch against the other migrations in the same folder. Removing an RLS setting can cause a new finding on an earlier file. Moving a migration within its folder does not count as deleting it. The patch reader skips paths outside the project and paths through symbolic links.

With the default settings, a patch that adds a medium finding sends the agent advice in `additionalContext`. An existing medium finding that just moves to another line stays quiet. Low findings stay quiet too. The shell check also reads simple `apply_patch` heredocs in Bash commands. It cannot reconstruct a patch built from variables at run time.

A denial sets `hookSpecificOutput.permissionDecision` to `deny`. The reason and fix go in `permissionDecisionReason`. A single blocking finding stops the whole patch. Codex does not support `ask` in `PreToolUse`. A request that would ask, such as deleting a migration, gets a warning in `systemMessage` and advice in `additionalContext`. The hook lets it proceed because the migration may never have run.

If a patch cannot be rebuilt, the checker logs the error and lets the tool run. A crash, timeout or invalid response can also let a tool run. There is no check after a shell command in this setup. A script can change a file without the hook seeing its contents. Cloud orchestration supports only global MCP hooks. It does not run this local command, even for MCP calls.

See [Codex verification](verification.md#codex-cli) for live results and limits. The event table below covers Cursor and Claude Code.

## What is checked

| Agent action | Cursor event | Claude Code event | Result on a high finding |
| --- | --- | --- | --- |
| Write or edit a `.sql`, `.env*` or code file | `preToolUse` (`Write`) | `PreToolUse` (`Write`, `Edit`, `MultiEdit`) | write is denied |
| Same file after it was written | `postToolUse` | `PostToolUse` | medium findings are added to the agent's context |
| Shell command (`supabase`, `psql`, `pgcli`, writes into `supabase/migrations`) | `beforeShellExecution` | `PreToolUse` (`Bash`) | command is denied. Cursor and Claude Code ask before deleting a migration. Codex only warns by default |
| Migration or root `.env*` file changed by a shell command (`sed -i`, `python`, ...) | not checked | `PostToolUse` and `PostToolUseFailure` (`Bash`) | the agent is told to fix the file (`decision: "block"`) |
| Supabase MCP `execute_sql` / `apply_migration` | `preToolUse` (`MCP:...`) | `PreToolUse` (`mcp__...`) | call is denied |

Details that keep false positives down:

- **Edits are checked as the full file after the edit**, together with the other migrations in `supabase/migrations`. A policy written in an earlier migration counts, and a table created in one migration and secured in the next does not fail.
- **Problems already in the project do not block unrelated edits.** Only findings in the file being written are reported.
- **Shell commands** are parsed for embedded SQL: quoted SQL (`psql -c "..."`, `supabase db query "..."`), heredocs (`psql <<EOF`), `-f file.sql`, and migrations written from the shell (`cat > supabase/migrations/x.sql <<EOF`). A leading `cd dir &&` is followed, so relative paths resolve the way the shell will run them.
  - `supabase db reset` (local) is allowed. `--linked` and `--db-url` are denied.
  - `supabase db push` is denied while the migrations contain high findings. `--dry-run` is always allowed.
- **Medium findings never block** with the default `failOn: "high"`. Neither does anything in `ignorePaths` or anything ignored with a reason.

## Optional: report existing dynamic SQL problems

The write-time hook normally checks only the SQL the agent is writing now. To measure how agents react to existing problems, you can opt in to a one-time notice:

```json
{
  "notifyExistingDynamicSql": true
}
```

After a `.sql` file write succeeds, the hook checks the project for unrelated `dynamic_sql_injection` findings. It does not block or change the write. If any remain, the agent is told once per session that they exist and that the PR description should mention them. Findings in the baseline stay hidden. To include those as well, set the separate option:

```json
{
  "notifyExistingDynamicSql": true,
  "notifyExistingDynamicSqlIncludeBaseline": true
}
```

Both settings default to `false`. When they are off, the extra project scan does not run and hook behavior is unchanged.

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
- After the command, the project is searched again for new `supabase` folders, so one that the command created by path is checked as well. Only its migrations are checked: env files next to it were not recorded before the command.

Good to know:

- **The change has already happened.** `PostToolUse` runs after the command, so it cannot undo the edit. `decision: "block"` tells Claude Code to stop and hand the message to the agent, which then fixes the file. Finding the problem is certain. Fixing it is up to the agent.
- **A failed command is handled the same way.** In a live session, `decision: "block"` from `PostToolUseFailure` reached the agent as a blocking error, just like `PostToolUse`.
- **Problems that were already there are not reported**, even in a file the command edited or renamed. A command that touches no watched file, such as `npm test`, produces no output.
- **A known problem that got worse is reported again.** For example, a view that runs with its owner's rights is a medium finding, and becomes high once a command enables RLS on the table it reads.
- **A changed migration is checked together with the other migrations.** If a command removes `enable row level security` from one migration, the table is reported even though it was created in another file.
- **Deleting a migration counts as a change.** If the deleted file was the one that enabled RLS, the table is reported.
- **A rewrite that keeps the time and size is still noticed**, because the content hash differs. Files over 512 KB are compared by time and size only.
- **A command started in the background is mostly not covered.** Claude Code fires `PostToolUse` when a background command starts, not when it finishes. Only a change that is already on disk at that moment is found. In a live session the hook ran 0.15 s after `sleep 3 && sed -i ...` started. The file had not changed yet, so nothing was reported. This is true for any hook that looks at the result of a command, not only this one. `PreToolUse` checks are not affected.
- **On a high finding the agent receives the message twice**: once as the reason for the block and once as added context.
- **A file outside the project is shown with a relative path**, such as `../../tmp/app/supabase/migrations/x.sql`.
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

- **The checker crashes.** The action is allowed. Claude Code shows the error as a system message. Cursor only gets the error on stderr.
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

- A hook call takes about 150 ms including Node startup. The check itself runs in 13 ms at p50 (see [verification](verification.md)). The default vendored launcher does not use `npx`, so there is no package lookup and no install step after cloning.
- **Fails open.** If the checker crashes or receives input it does not understand, it allows the action and logs the error.
  - Cursor gets `{"permission":"allow"}`. Claude Code gets an informational `systemMessage`.
  - SQL that cannot be parsed is reported as low and does not block.
- **Missing checker.** If the launcher cannot find `cli.cjs` and `libpg-query.wasm`, it returns a message that says supabase-guardrails is not running, why, and how to fix it. Cursor receives it in `user_message` and `agent_message`. Claude Code explicitly allows only `Write`, `Edit` and `MultiEdit`; for Bash or MCP calls it emits `systemMessage` without approving the call, so Claude Code's normal confirmation still applies.
- **Check the installation.** Run `npx supabase-guardrails doctor`, or `node .supabase-guardrails/cli.cjs doctor` in a clone. It checks the hook settings, git tracking, the vendored files in a fresh-clone state, and the Node.js version. `init` runs the same check once.
- **Deduplication.** Cursor also runs Claude Code hooks from `.claude/settings.json`, so one tool call can reach the checker twice. The first call for a `tool_use_id` does the work and the other returns immediately.
  - `beforeShellExecution` is deduplicated separately, because it is the only Cursor event that can ask the user for confirmation.
  - Lock files live in `$SUPABASE_GUARDRAILS_STATE_DIR`, which defaults to `<tmp>/supabase-guardrails-hooks-<uid>` (private to your user), and expire after two minutes.

## Cursor Cloud Agents specifics

Cloud agents run the project hooks from `.cursor/hooks.json`, but not every Cursor hook event exists there:

- `beforeMCPExecution` and `afterMCPExecution` do not run in cloud agents. HTTP MCP tools instead reach the generic `preToolUse` / `postToolUse` events with `tool_name` set to `MCP:<tool_name>`.
- `preToolUse` can deny an HTTP MCP call in a cloud agent. It does not include the MCP server name, so the default matcher uses the Supabase-shaped tool names `execute_sql` and `apply_migration`. MCP SQL is treated as Supabase-bound even when the checkout has no local `supabase/` directory; an explicit `supabase: false` project setting is still respected.
- Cursor ignores `updated_input` for HTTP MCP tools in cloud agents. `postToolUse` receives redacted output rather than the tool result, so the hook cannot inspect or replace MCP results there.
- `preToolUse` cannot ask the user; the checker maps an `ask` outcome there to `allow`. Use `beforeShellExecution` for shell commands that need confirmation.
- Cloud agents can start with read-only exploratory turns in which hooks do not run. They start once the environment is writable.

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

Live Claude Code sessions covered shell commands, blocked `Write` calls, a blocked MCP `apply_migration` and an allowed MCP `execute_sql`. See [verification](verification.md#claude-code) for the cases still open.

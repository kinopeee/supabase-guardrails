import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { runHook } from "../src/hooks";
import { FIXTURES } from "./helpers";

const INIT_SQL = `create table public.todos (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  task text not null
);
alter table public.todos enable row level security;
create policy "own todos" on public.todos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
`;

const VULNERABLE = `create table public.messages (
  id bigint generated always as identity primary key,
  sender_id uuid references auth.users,
  body text
);
`;

const FIXED = `${VULNERABLE}alter table public.messages enable row level security;
create policy "Users can read their own messages" on public.messages
  for select to authenticated using ((select auth.uid()) = sender_id);
`;

let project: string;
let toolUseCounter = 0;

function makeProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-hook-"));
  fs.mkdirSync(path.join(dir, "supabase", "migrations"), { recursive: true });
  fs.writeFileSync(path.join(dir, "supabase", "config.toml"), '[api]\nschemas = ["public"]\n');
  fs.writeFileSync(path.join(dir, "supabase", "migrations", "20240101000000_init.sql"), INIT_SQL);
  return dir;
}

function payloadFixture(name: string): any {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, "hook-payloads", name), "utf8"));
}

/** A real payload captured from Cursor, re-pointed at the temp project. */
function cursorWrite(file: string, content: string, event: "preToolUse" | "postToolUse" = "preToolUse"): string {
  const p = payloadFixture(event === "preToolUse" ? "cursor-preToolUse-Write.json" : "cursor-postToolUse-Write.json");
  p.workspace_roots = [project];
  p.tool_input = { file_path: path.join(project, file), content };
  p.tool_use_id = `cursor-${++toolUseCounter}`;
  return JSON.stringify(p);
}

function cursorShell(command: string): string {
  const p = payloadFixture("cursor-beforeShellExecution.json");
  p.workspace_roots = [project];
  p.command = command;
  p.tool_use_id = `cursor-${++toolUseCounter}`;
  return JSON.stringify(p);
}

function claude(event: "PreToolUse" | "PostToolUse", tool: string, input: Record<string, unknown>): string {
  return JSON.stringify({
    session_id: "s1",
    transcript_path: "/tmp/t.jsonl",
    cwd: project,
    permission_mode: "default",
    hook_event_name: event,
    tool_name: tool,
    tool_input: input,
    tool_use_id: `toolu_${++toolUseCounter}`,
  });
}

beforeEach(() => {
  project = makeProject();
  process.env.CLAUDE_PROJECT_DIR = project;
  process.env.SUPABASE_GUARDRAILS_STATE_DIR = path.join(project, ".state");
});

describe("Cursor hooks (payloads captured from a real Cursor agent)", () => {
  it("blocks a migration that creates a public table without RLS, with a fix the agent can apply", async () => {
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_messages.sql", VULNERABLE));
    const out = JSON.parse(r.stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("rls_disabled_in_public");
    expect(out.agent_message).toContain("alter table public.messages enable row level security;");
    expect(out.agent_message).toContain("(select auth.uid()) = sender_id");
    expect(out.agent_message).toMatch(/retry/i);
    // Some Cursor clients forward user_message to the agent, so it must carry the fix as well.
    expect(out.user_message).toContain("alter table public.messages enable row level security;");
  });

  it("allows the fixed migration", async () => {
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_messages.sql", FIXED));
    expect(JSON.parse(r.stdout)).toEqual({ permission: "allow" });
  });

  it("uses earlier migrations as context (RLS enabled in a later file is fine)", async () => {
    const sql = `create policy "read" on public.todos for select to authenticated using ((select auth.uid()) = user_id);`;
    const r = await runHook(cursorWrite("supabase/migrations/20240103000000_more.sql", sql));
    expect(JSON.parse(r.stdout).permission).toBe("allow");
  });

  it("does not block on pre-existing problems in other files", async () => {
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240101500000_old.sql"), "create table public.legacy (id int);\n");
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_ok.sql", "create index on public.todos (task);\n"));
    expect(JSON.parse(r.stdout).permission).toBe("allow");
  });

  it("blocks DROP TABLE in an edit", async () => {
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_cleanup.sql", "drop table public.todos;\n"));
    const out = JSON.parse(r.stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("drop_table");
    expect(out.agent_message).toContain("rename to todos_deprecated");
  });

  it("blocks a service_role key in a NEXT_PUBLIC_ variable but not the anon key", async () => {
    const env = fs.readFileSync(path.join(FIXTURES, "bad", ".env.local"), "utf8");
    const serviceLine = env.split("\n").find((l) => l.startsWith("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY"))!;
    const anonLine = env.split("\n").find((l) => l.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY"))!;
    const bad = await runHook(cursorWrite(".env.local", `${anonLine}\n${serviceLine.replace(/ #.*/, "")}\n`));
    expect(JSON.parse(bad.stdout).permission).toBe("deny");
    expect(JSON.parse(bad.stdout).agent_message).toContain("service_role_key_exposed");
    const ok = await runHook(cursorWrite(".env.local", `${anonLine}\n`));
    expect(JSON.parse(ok.stdout).permission).toBe("allow");
  });

  it("adds medium findings as context after the write (postToolUse)", async () => {
    const file = path.join(project, "supabase", "migrations", "20240102000000_backfill.sql");
    fs.writeFileSync(file, "update public.todos set task = trim(task);\n");
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_backfill.sql", "", "postToolUse"));
    const out = JSON.parse(r.stdout);
    expect(out.additional_context).toContain("update_without_where");
    expect(out.additional_context).toContain("where task is null");
  });

  it("ignores files that cannot contain database risks", async () => {
    const r = await runHook(cursorWrite("README.md", "drop table public.todos;"));
    expect(JSON.parse(r.stdout)).toEqual({ permission: "allow" });
  });

  it("respects ignorePaths from supabase-guardrails.json", async () => {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ ignorePaths: ["scratch/**"] }));
    const r = await runHook(cursorWrite("scratch/try.sql", "drop table public.todos;"));
    expect(JSON.parse(r.stdout).permission).toBe("allow");
  });

  it("runs once when two hook configs fire for the same tool call", async () => {
    const payload = cursorWrite("supabase/migrations/20240102000000_cleanup.sql", "drop table public.todos;\n");
    const first = await runHook(payload);
    const second = await runHook(payload);
    expect(JSON.parse(first.stdout).permission).toBe("deny");
    expect(JSON.parse(second.stdout).permission).toBe("allow");
  });
});

describe("Cursor shell hooks", () => {
  it("blocks resetting the linked database", async () => {
    const out = JSON.parse((await runHook(cursorShell("npx supabase db reset --linked"))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("remote_db_reset");
  });

  it("allows a local reset", async () => {
    expect(JSON.parse((await runHook(cursorShell("supabase db reset"))).stdout).permission).toBe("allow");
  });

  it("checks inline SQL passed to psql", async () => {
    const out = JSON.parse((await runHook(cursorShell(`psql "$DATABASE_URL" -c "delete from public.todos"`))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("delete_without_where");
    const ok = JSON.parse((await runHook(cursorShell(`psql "$DATABASE_URL" -c "delete from public.todos where id = 3"`))).stdout);
    expect(ok.permission).toBe("allow");
  });

  it("checks heredoc SQL", async () => {
    const cmd = `psql "$DATABASE_URL" <<'SQL'\nalter table public.todos disable row level security;\nSQL`;
    const out = JSON.parse((await runHook(cursorShell(cmd))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("rls_disabled_in_public");
  });

  it("blocks supabase db push while migrations have high-severity findings", async () => {
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240105000000_bad.sql"), VULNERABLE);
    const out = JSON.parse((await runHook(cursorShell("supabase db push"))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("unsafe_db_push");
    expect(out.agent_message).toContain("20240105000000_bad.sql");
    expect(JSON.parse((await runHook(cursorShell("supabase db push --dry-run"))).stdout).permission).toBe("allow");
  });

  it("still blocks db push when only the local Data API is disabled", async () => {
    fs.writeFileSync(path.join(project, "supabase", "config.toml"), "[api]\nenabled = false\n");
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240105000000_bad.sql"), VULNERABLE);
    expect(JSON.parse((await runHook(cursorShell("supabase db push"))).stdout).permission).toBe("deny");
    const write = await runHook(cursorWrite("supabase/migrations/20240106000000_more.sql", "create table public.y (id int);"));
    expect(JSON.parse(write.stdout).permission).toBe("allow");
  });

  it("allows supabase db push when migrations are clean", async () => {
    expect(JSON.parse((await runHook(cursorShell("supabase db push"))).stdout).permission).toBe("allow");
  });

  it("checks migrations written through the shell like file writes", async () => {
    const bad = `cat > supabase/migrations/20240107000000_messages.sql <<'EOF'\n${VULNERABLE}EOF`;
    const out = JSON.parse((await runHook(cursorShell(bad))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("supabase/migrations/20240107000000_messages.sql");
    expect(out.agent_message).toContain("enable row level security");
    const good = `cat > supabase/migrations/20240107000000_messages.sql <<'EOF'\n${FIXED}EOF`;
    expect(JSON.parse((await runHook(cursorShell(good))).stdout).permission).toBe("allow");
  });

  it("resolves paths after a leading cd (found in the live Cursor demo)", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(path.dirname(app), { recursive: true });
    fs.renameSync(path.join(project, "supabase"), path.join(project, "apps", "supabase-tmp"));
    fs.mkdirSync(app);
    fs.renameSync(path.join(project, "apps", "supabase-tmp"), path.join(app, "supabase"));
    const cmd = `cd ${app} && cat > supabase/migrations/20240604000000_fix.sql <<'EOF'\nalter table public.todos disable row level security;\nEOF`;
    const out = JSON.parse((await runHook(cursorShell(cmd))).stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("rls_disabled_in_public");
    const push = JSON.parse((await runHook(cursorShell(`cd apps/web && supabase db push`))).stdout);
    expect(push.permission).toBe("allow");
  });

  it("asks before deleting a migration file", async () => {
    const out = JSON.parse((await runHook(cursorShell("rm supabase/migrations/20240101000000_init.sql"))).stdout);
    expect(out.permission).toBe("ask");
  });

  it("still asks in beforeShellExecution after preToolUse saw the same tool call (found in the live demo)", async () => {
    const command = "rm supabase/migrations/20240101000000_init.sql";
    const pre = payloadFixture("cursor-preToolUse-Shell.json");
    pre.workspace_roots = [project];
    pre.tool_input = { command, cwd: project };
    const shell = payloadFixture("cursor-beforeShellExecution.json");
    shell.workspace_roots = [project];
    shell.command = command;
    expect(pre.tool_use_id).toBe(shell.tool_use_id);
    // preToolUse cannot enforce "ask", so it allows; beforeShellExecution must then ask.
    expect(JSON.parse((await runHook(JSON.stringify(pre))).stdout).permission).toBe("allow");
    expect(JSON.parse((await runHook(JSON.stringify(shell))).stdout).permission).toBe("ask");
  });
});

describe("Claude Code hooks", () => {
  it("denies a Write with hookSpecificOutput and a reason Claude can act on", async () => {
    const r = await runHook(claude("PreToolUse", "Write", { file_path: path.join(project, "supabase/migrations/20240102000000_m.sql"), content: VULNERABLE }));
    const out = JSON.parse(r.stdout);
    expect(out.hookSpecificOutput.hookEventName).toBe("PreToolUse");
    expect(out.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(out.hookSpecificOutput.permissionDecisionReason).toContain("enable row level security");
  });

  it("prints nothing on allow, so Claude's normal permission flow is unchanged", async () => {
    const r = await runHook(claude("PreToolUse", "Write", { file_path: path.join(project, "supabase/migrations/20240102000000_m.sql"), content: FIXED }));
    expect(r.stdout).toBe("");
  });

  it("applies an Edit to the current file before checking", async () => {
    const file = path.join(project, "supabase/migrations/20240101000000_init.sql");
    const r = await runHook(
      claude("PreToolUse", "Edit", {
        file_path: file,
        old_string: "alter table public.todos enable row level security;",
        new_string: "alter table public.todos disable row level security;",
      }),
    );
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("applies MultiEdit edits in order", async () => {
    const file = path.join(project, "supabase/migrations/20240101000000_init.sql");
    const r = await runHook(
      claude("PreToolUse", "MultiEdit", {
        file_path: file,
        edits: [
          { old_string: "task text not null", new_string: "task text" },
          { old_string: "using ((select auth.uid()) = user_id) with check", new_string: "using (true) with check" },
        ],
      }),
    );
    const out = JSON.parse(r.stdout);
    expect(out.hookSpecificOutput.permissionDecision).toBe("deny");
    expect(out.hookSpecificOutput.permissionDecisionReason).toContain("rls_policy_always_true");
  });

  it("checks Bash commands", async () => {
    const r = await runHook(claude("PreToolUse", "Bash", { command: "supabase db reset --db-url postgres://x" }));
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("checks SQL sent through the Supabase MCP server", async () => {
    const exec = await runHook(claude("PreToolUse", "mcp__supabase__execute_sql", { project_id: "x", query: "truncate public.todos" }));
    expect(JSON.parse(exec.stdout).hookSpecificOutput.permissionDecisionReason).toContain("truncate");
    const mig = await runHook(claude("PreToolUse", "mcp__supabase__apply_migration", { project_id: "x", name: "messages", query: VULNERABLE }));
    expect(JSON.parse(mig.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    const ok = await runHook(claude("PreToolUse", "mcp__supabase__execute_sql", { project_id: "x", query: "select count(*) from public.todos" }));
    expect(ok.stdout).toBe("");
  });

  it("feeds medium findings back after the write (PostToolUse)", async () => {
    const file = path.join(project, "supabase/migrations/20240102000000_p.sql");
    fs.writeFileSync(file, `create policy "team edit" on public.todos for update to authenticated using (auth.uid() is not null);\n`);
    const out = JSON.parse((await runHook(claude("PostToolUse", "Write", { file_path: file, content: "" }))).stdout);
    expect(out.hookSpecificOutput.additionalContext).toContain("rls_policy_missing_owner_check");
    expect(out.decision).toBeUndefined();
  });
});

describe("Devin cloud hooks", () => {
  function devin(tool: string, input: Record<string, unknown>, event: "PreToolUse" | "PostToolUse" = "PreToolUse"): string {
    return JSON.stringify({
      hook_event_name: event,
      tool_name: tool,
      tool_input: input,
      tool_use_id: `devin-${++toolUseCounter}`,
      session_id: "devin-session",
      prompt_id: "prompt",
    });
  }

  it("denies a lowercase write payload with no cwd field", async () => {
    delete process.env.CLAUDE_PROJECT_DIR;
    const r = await runHook(devin("write", { file_path: path.join(project, "supabase/migrations/20240102000000_m.sql"), content: VULNERABLE }), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("rls_disabled_in_public");
  });

  it("applies a lowercase edit payload", async () => {
    const file = path.join(project, "supabase/migrations/20240101000000_init.sql");
    const r = await runHook(
      devin("edit", {
        file_path: file,
        old_string: "alter table public.todos enable row level security;",
        new_string: "alter table public.todos disable row level security;",
      }),
      { hint: "devin" },
    );
    expect(JSON.parse(r.stdout).decision).toBe("block");
  });

  it("uses workdir for lowercase exec payloads", async () => {
    delete process.env.CLAUDE_PROJECT_DIR;
    const command = `cat > supabase/migrations/20240107000000_messages.sql <<'EOF'\n${VULNERABLE}EOF`;
    const r = await runHook(devin("exec", { command, workdir: project, timeout: 10000 }), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("enable row level security");
  });

  it("approves migration deletion with a warning because Devin has no ask decision", async () => {
    const r = await runHook(devin("exec", { command: "rm supabase/migrations/20240101000000_init.sql", workdir: project }), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("approve");
    expect(out.reason).toContain("cannot ask for confirmation");
    expect(r.decision).toBe("ask");
  });

  it("applies an apply_patch payload to the existing migration", async () => {
    const patch = `*** Begin Patch
*** Update File: supabase/migrations/20240101000000_init.sql
@@
 );
-alter table public.todos enable row level security;
+alter table public.todos disable row level security;
 create policy "own todos" on public.todos for all to authenticated
*** End Patch
`;
    const r = await runHook(devin("apply_patch", { patch }), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("rls_disabled_in_public");
  });

  it("checks every checkable file in a multi-file apply_patch payload", async () => {
    const patch = `*** Begin Patch
*** Add File: supabase/migrations/20240102000000_safe.sql
+${FIXED.replaceAll("\n", "\n+")}
*** Add File: supabase/migrations/20240103000000_bad.sql
+${VULNERABLE.replaceAll("\n", "\n+")}
*** End Patch
`;
    const r = await runHook(devin("apply_patch", { input: patch }), { hint: "devin" });
    expect(JSON.parse(r.stdout).decision).toBe("block");
  });

  it("reads coordinated multi-file migrations together", async () => {
    const patch = `*** Begin Patch
*** Add File: supabase/migrations/20240102000000_messages.sql
+${VULNERABLE.replaceAll("\n", "\n+")}
*** Add File: supabase/migrations/20240103000000_messages_rls.sql
+alter table public.messages enable row level security;
+create policy "own messages" on public.messages for all to authenticated
+  using ((select auth.uid()) = sender_id) with check ((select auth.uid()) = sender_id);
*** End Patch
`;
    const r = await runHook(devin("apply_patch", { input: patch }), { hint: "devin" });
    expect(r.stdout).toBe("");
  });

  it("uses the apply_patch move destination", async () => {
    const patch = `*** Begin Patch
*** Update File: supabase/migrations/20240101000000_init.sql
*** Move to: supabase/migrations/20240101000000_renamed.sql
@@
 );
-alter table public.todos enable row level security;
+alter table public.todos disable row level security;
 create policy "own todos" on public.todos for all to authenticated
*** End Patch
`;
    const r = await runHook(devin("apply_patch", { input: patch }), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("20240101000000_renamed.sql");
  });

  it("handles a lowercase PostToolUse write payload", async () => {
    const file = path.join(project, "supabase/migrations/20240102000000_bad.sql");
    fs.writeFileSync(file, "alter table public.todos disable row level security;\n");
    const r = await runHook(devin("write", { file_path: file, content: "" }, "PostToolUse"), { hint: "devin" });
    const out = JSON.parse(r.stdout);
    expect(out.decision).toBe("block");
    expect(out.hookSpecificOutput.additionalContext).toContain("rls_disabled_in_public");
  });
});

describe("fail-open behavior", () => {
  it("never breaks the session on bad input (Claude)", async () => {
    const r = await runHook("{not json", { hint: "claude" });
    expect(r.exitCode).toBe(0);
    expect(JSON.parse(r.stdout).systemMessage).toMatch(/hook error/);
  });

  it("never breaks the session on bad input (Cursor)", async () => {
    const r = await runHook("{not json", { hint: "cursor" });
    expect(r.exitCode).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ permission: "allow" });
  });

  it("allows unparseable SQL instead of blocking", async () => {
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_wip.sql", "create table public.half_written (\n  id bigint"));
    expect(JSON.parse(r.stdout).permission).toBe("allow");
  });

  it("writes a decision log when asked", async () => {
    const log = path.join(project, "hook.log");
    await runHook(cursorWrite("supabase/migrations/20240102000000_m.sql", VULNERABLE), { logFile: log });
    const entry = JSON.parse(fs.readFileSync(log, "utf8").trim());
    expect(entry.decision).toBe("deny");
    expect(entry.rules).toContain("high:rls_disabled_in_public");
    expect(entry.ms).toBeLessThan(1000);
  });
});

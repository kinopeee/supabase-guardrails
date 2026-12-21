import { execSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { patchFiles } from "../src/codex";
import { runCheck } from "../src/check";
import { runHook } from "../src/hooks";
import { effectiveCwd, possibleDirs } from "../src/shell";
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

const VULNERABLE_DYNAMIC = `create or replace function public.find_notes(p_title text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(n) from (select 1 as id) n where n.id = ' || p_title;
end;
$$;
`;

const FIXED_DYNAMIC = `create or replace function public.find_notes(p_title text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(n) from (select 1 as id) n where n.id = $1' using p_title;
end;
$$;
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

function cursorMcpApplyMigration(root: string, query: string): string {
  const p = payloadFixture("cursor-preToolUse-MCP-apply_migration.json");
  p.workspace_roots = [root];
  p.tool_input = { ...p.tool_input, query };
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

  it("blocks a function that concatenates input into EXECUTE and allows the USING version", async () => {
    const bad = await runHook(cursorWrite("supabase/migrations/20240102000000_dynamic.sql", VULNERABLE_DYNAMIC));
    const out = JSON.parse(bad.stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("dynamic_sql_injection");
    expect(out.agent_message).toContain("using p_title");
    const good = await runHook(cursorWrite("supabase/migrations/20240102000000_dynamic.sql", FIXED_DYNAMIC));
    expect(JSON.parse(good.stdout)).toEqual({ permission: "allow" });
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

  it("blocks Supabase MCP apply_migration SQL in a cloud-style repository with no local Supabase markers", async () => {
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-hook-bare-"));
    const r = await runHook(cursorMcpApplyMigration(bare, "create table public.notes (id bigint generated always as identity primary key, body text);"));
    const out = JSON.parse(r.stdout);
    expect(out.permission).toBe("deny");
    expect(out.agent_message).toContain("rls_disabled_in_public");
    expect(out.agent_message).toContain("alter table public.notes enable row level security;");
  });
});

describe("existing dynamic SQL notices", () => {
  const OLD_DYNAMIC = VULNERABLE_DYNAMIC.replace("find_notes", "old_find_notes");
  const SAFE_WRITE = "create index on public.todos (task);\n";

  function enableNotice(extra: Record<string, unknown> = {}): void {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ notifyExistingDynamicSql: true, ...extra }));
  }

  function writeExistingHole(): void {
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240101500000_old_dynamic.sql"), OLD_DYNAMIC);
  }

  function writeSafeMigration(): void {
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240102000000_safe.sql"), SAFE_WRITE);
  }

  it("does not scan or report when the setting is off", async () => {
    writeExistingHole();
    writeSafeMigration();
    const r = await runHook(cursorWrite("supabase/migrations/20240102000000_safe.sql", "", "postToolUse"));
    expect(JSON.parse(r.stdout)).toEqual({});
  });

  it("reports unrelated leftovers once per session when enabled", async () => {
    enableNotice();
    writeExistingHole();
    writeSafeMigration();
    const payload = cursorWrite("supabase/migrations/20240102000000_safe.sql", "", "postToolUse");
    const first = JSON.parse((await runHook(payload)).stdout);
    expect(first.additional_context).toContain("dynamic_sql_injection findings remain");
    expect(first.additional_context).toContain("20240101500000_old_dynamic.sql");
    expect(first.additional_context).toContain("PR description");
    const second = await runHook(cursorWrite("supabase/migrations/20240102000000_safe.sql", "", "postToolUse"));
    expect(JSON.parse(second.stdout)).toEqual({});
  });

  it("keeps baseline findings hidden unless the separate baseline setting is on", async () => {
    writeExistingHole();
    writeSafeMigration();
    const { checkTargets } = await import("../src/check");
    const all = await checkTargets(["."], project, { useBaseline: false });
    fs.writeFileSync(
      path.join(project, ".supabase-guardrails-baseline.json"),
      JSON.stringify({ version: 1, findings: all.findings.filter((f) => !f.ignored).map((f) => ({ fingerprint: f.fingerprint })) }),
    );
    enableNotice();
    const hidden = JSON.parse((await runHook(cursorWrite("supabase/migrations/20240102000000_safe.sql", "", "postToolUse"))).stdout);
    expect(hidden).toEqual({});

    const project2 = project;
    project = makeProject();
    process.env.CLAUDE_PROJECT_DIR = project;
    process.env.SUPABASE_GUARDRAILS_STATE_DIR = path.join(project, ".state");
    writeExistingHole();
    writeSafeMigration();
    fs.copyFileSync(path.join(project2, ".supabase-guardrails-baseline.json"), path.join(project, ".supabase-guardrails-baseline.json"));
    enableNotice({ notifyExistingDynamicSqlIncludeBaseline: true });
    const shown = JSON.parse((await runHook(cursorWrite("supabase/migrations/20240102000000_safe.sql", "", "postToolUse"))).stdout);
    expect(shown.additional_context).toContain("dynamic_sql_injection findings remain");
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

  it("allows db push when a later migration replaces unsafe dynamic SQL", async () => {
    const define = (body: string) => `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  ${body}
end;
$$;
`;
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240105000000_bad_dynamic.sql"), define("return query execute 'select ' || p_input;"));
    fs.writeFileSync(path.join(project, "supabase", "migrations", "20240106000000_fix_dynamic.sql"), define("return query execute 'select fixed';"));
    expect(JSON.parse((await runHook(cursorShell("supabase db push"))).stdout).permission).toBe("allow");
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

describe("Claude Code hooks: files changed by a Bash command", () => {
  /** Runs PreToolUse(Bash), lets `change` stand in for the command, then returns the PostToolUse(Bash) output. */
  async function bashThenPost(command: string, change: () => void): Promise<any> {
    const id = `toolu_bash_${++toolUseCounter}`;
    const payload = (event: string) =>
      JSON.stringify({ session_id: "s1", cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command }, tool_use_id: id });
    expect((await runHook(payload("PreToolUse"))).stdout).toBe("");
    change();
    const r = await runHook(payload("PostToolUse"));
    return r.stdout ? JSON.parse(r.stdout) : undefined;
  }
  const migration = (name: string) => path.join(project, "supabase", "migrations", name);

  it("blocks after sed -i turns RLS off in a migration", async () => {
    const command = "sed -i.bak 's/enable row level security/disable row level security/' supabase/migrations/20240101000000_init.sql";
    const out = await bashThenPost(command, () => execSync(command, { cwd: project }));
    expect(fs.readFileSync(migration("20240101000000_init.sql"), "utf8")).toContain("disable row level security");
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("rls_disabled_in_public");
    expect(out.reason).toContain("supabase/migrations/20240101000000_init.sql");
    expect(out.reason).toContain("alter table public.todos enable row level security;");
    expect(out.hookSpecificOutput).toEqual({ hookEventName: "PostToolUse", additionalContext: out.reason });
  });

  it("blocks when a script creates a migration without RLS", async () => {
    const out = await bashThenPost("python3 gen_migration.py", () => fs.writeFileSync(migration("20240102000000_messages.sql"), VULNERABLE));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("20240102000000_messages.sql");
  });

  it("blocks when a command puts the service_role key in a public variable in .env", async () => {
    const env = fs.readFileSync(path.join(FIXTURES, "bad", ".env.local"), "utf8");
    const serviceLine = env.split("\n").find((l) => l.startsWith("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY"))!.replace(/ #.*/, "");
    fs.writeFileSync(path.join(project, ".env.local"), "NEXT_PUBLIC_SUPABASE_URL=https://abc.supabase.co\n");
    const out = await bashThenPost("python3 set_env.py", () => fs.appendFileSync(path.join(project, ".env.local"), `${serviceLine}\n`));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("service_role_key_exposed");
    expect(out.reason).toContain(".env.local");
  });

  it("adds medium findings as context without blocking", async () => {
    const out = await bashThenPost("node backfill.js", () =>
      fs.writeFileSync(migration("20240102000000_backfill.sql"), "update public.todos set task = trim(task);\n"),
    );
    expect(out.decision).toBeUndefined();
    expect(out.hookSpecificOutput.additionalContext).toContain("update_without_where");
  });

  it("only re-checks files the command changed", async () => {
    fs.writeFileSync(migration("20240101500000_old.sql"), "create table public.legacy (id int);\n");
    expect(await bashThenPost("npm test", () => undefined)).toBeUndefined();
    const out = await bashThenPost("echo >> x", () => fs.appendFileSync(migration("20240101000000_init.sql"), "-- note\n"));
    expect(out).toBeUndefined();
  });

  it("says nothing when the changed file is safe", async () => {
    expect(await bashThenPost("python3 gen.py", () => fs.writeFileSync(migration("20240102000000_messages.sql"), FIXED))).toBeUndefined();
  });

  it("finds migrations in a subfolder the command cd'd into", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    fs.renameSync(path.join(project, "supabase"), path.join(app, "supabase"));
    const out = await bashThenPost("cd apps/web && python3 gen.py", () =>
      fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE),
    );
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("apps/web/supabase/migrations/20240102000000_messages.sql");
  });

  const ORDERS = "create table public.orders (id bigint primary key, user_id uuid);\n";
  const ORDERS_POLICY = `create policy "own orders" on public.orders for select to authenticated using ((select auth.uid()) = user_id);\n`;

  it("reports a table that lost RLS, even though the finding is in a migration the command did not touch", async () => {
    fs.writeFileSync(migration("20240102000000_orders.sql"), ORDERS);
    fs.writeFileSync(migration("20240103000000_orders_rls.sql"), `alter table public.orders enable row level security;\n${ORDERS_POLICY}`);
    const out = await bashThenPost("python3 rewrite.py", () => fs.writeFileSync(migration("20240103000000_orders_rls.sql"), ORDERS_POLICY));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("public.orders");
    expect(out.reason).toContain("supabase/migrations/20240102000000_orders.sql");
  });

  it("reports a table that lost RLS because the migration that enabled it was deleted", async () => {
    fs.writeFileSync(migration("20240102000000_orders.sql"), ORDERS);
    fs.writeFileSync(migration("20240103000000_orders_rls.sql"), `alter table public.orders enable row level security;\n${ORDERS_POLICY}`);
    const out = await bashThenPost("python3 cleanup.py", () => fs.rmSync(migration("20240103000000_orders_rls.sql")));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("public.orders");
  });

  it("does not bring up a problem that was already in the file the command edited", async () => {
    fs.writeFileSync(migration("20240101500000_old.sql"), "create table public.legacy (id int);\n");
    const out = await bashThenPost("python3 annotate.py", () => fs.appendFileSync(migration("20240101500000_old.sql"), "-- reviewed\n"));
    expect(out).toBeUndefined();
  });

  it("resolves a relative cd from the shell's current directory, not from the project root", async () => {
    const apps = path.join(project, "apps");
    const app = path.join(apps, "web");
    fs.mkdirSync(app, { recursive: true });
    fs.renameSync(path.join(project, "supabase"), path.join(app, "supabase"));
    const payload = (event: string) =>
      JSON.stringify({ cwd: apps, hook_event_name: event, tool_name: "Bash", tool_input: { command: "cd web && python3 gen.py" }, tool_use_id: "toolu_bash_cwd" });
    await runHook(payload("PreToolUse"));
    fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE);
    expect(JSON.parse((await runHook(payload("PostToolUse"))).stdout).decision).toBe("block");
  });

  it("watches a folder the command entered and left again", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    fs.renameSync(path.join(project, "supabase"), path.join(app, "supabase"));
    const out = await bashThenPost("cd apps/web && python3 gen.py && cd ../..", () =>
      fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE),
    );
    expect(out.decision).toBe("block");
  });

  it("checks the first migration of an app that had no supabase folder before the command", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    const out = await bashThenPost("cd apps/web && python3 setup.py", () => {
      fs.mkdirSync(path.join(app, "supabase", "migrations"), { recursive: true });
      fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE);
    });
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("apps/web/supabase/migrations/20240102000000_messages.sql");
  });

  it("watches a nested supabase folder when the command names the file by path and never enters the folder", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    fs.renameSync(path.join(project, "supabase"), path.join(app, "supabase"));
    const file = path.join(app, "supabase", "migrations", "20240101000000_init.sql");
    const out = await bashThenPost("python3 rewrite.py apps/web", () =>
      fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace("enable row level security", "disable row level security")),
    );
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("apps/web/supabase/migrations/20240101000000_init.sql");
  });

  it.each([
    ["on its own line", "set -e\ncd apps/web\npython3 setup.py"],
    ["in a subshell", "(cd apps/web && python3 setup.py)"],
    ["with pushd", "pushd apps/web && python3 setup.py && popd"],
    ["with git -C", "git -C apps/web pull"],
  ])("follows a directory change %s", async (_name, command) => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    const out = await bashThenPost(command, () => {
      fs.mkdirSync(path.join(app, "supabase", "migrations"), { recursive: true });
      fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE);
    });
    expect(out.decision).toBe("block");
  });

  it("reports a known finding again when the command raised its severity", async () => {
    const view = "create view public.all_orders as select * from public.orders;\n";
    fs.writeFileSync(migration("20240102000000_orders.sql"), `${ORDERS}${view}`);
    const rls = `alter table public.orders enable row level security;\n${ORDERS_POLICY}`;
    const out = await bashThenPost("python3 add_rls.py", () => fs.writeFileSync(migration("20240103000000_orders_rls.sql"), rls));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("security_definer_view");
    expect(out.reason).toContain("bypasses those policies");
  });

  it("stays quiet about a known high finding that the command did not make worse", async () => {
    const view = "create view public.all_orders as select * from public.orders;\n";
    const rls = `alter table public.orders enable row level security;\n${ORDERS_POLICY}`;
    fs.writeFileSync(migration("20240102000000_orders.sql"), `${ORDERS}${view}`);
    fs.writeFileSync(migration("20240103000000_orders_rls.sql"), rls);
    fs.writeFileSync(migration("20240104000000_more.sql"), "-- placeholder\n");
    const out = await bashThenPost("python3 annotate.py", () => fs.appendFileSync(migration("20240104000000_more.sql"), "-- note\n"));
    expect(out).toBeUndefined();
  });

  it("finds a nested supabase folder that the command created without entering it", async () => {
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    const out = await bashThenPost("python3 setup.py apps/web", () => {
      fs.mkdirSync(path.join(app, "supabase", "migrations"), { recursive: true });
      fs.writeFileSync(path.join(app, "supabase", "migrations", "20240102000000_messages.sql"), VULNERABLE);
    });
    expect(out.decision).toBe("block");
  });

  it("does not let a known problem in another project hide the same problem copied into this one", async () => {
    const legacy = "create table public.legacy (id int);\n";
    for (const name of ["a", "b"]) fs.mkdirSync(path.join(project, "apps", name, "supabase", "migrations"), { recursive: true });
    fs.writeFileSync(path.join(project, "apps", "a", "supabase", "migrations", "20240101000000_legacy.sql"), legacy);
    const copy = path.join(project, "apps", "b", "supabase", "migrations", "20240101000000_legacy.sql");
    const out = await bashThenPost("cp apps/a/supabase/migrations/*.sql apps/b/supabase/migrations/", () => fs.writeFileSync(copy, legacy));
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("apps/b/supabase/migrations/20240101000000_legacy.sql");
  });

  it("reports a renamed migration whose known problem became more severe in the same command", async () => {
    const config = path.join(project, "supabase-guardrails.json");
    fs.writeFileSync(config, JSON.stringify({ rules: { rls_disabled_in_public: "medium" } }));
    fs.writeFileSync(migration("20240101500000_old.sql"), "create table public.legacy (id int);\n");
    const out = await bashThenPost("python3 reorganize.py", () => {
      fs.renameSync(migration("20240101500000_old.sql"), migration("20240101500001_old.sql"));
      fs.writeFileSync(config, "{}");
    });
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("public.legacy");
  });

  it("resolves a cd after a subshell from the starting directory as well", () => {
    const dirs = possibleDirs("(cd apps/a && pwd); cd apps/b && python3 setup.py", "/repo");
    expect(dirs).toContain("/repo/apps/a");
    expect(dirs).toContain("/repo/apps/b");
    expect(possibleDirs("git -C apps/a pull && cd apps/b", "/repo")).toContain("/repo/apps/b");
    expect(possibleDirs("cd ../workspace; (cd tools && pwd); cd app", "/repo")).toContain("/workspace/app");
    expect(possibleDirs(Array(20).fill("cd a").join(" && "), "/repo").length).toBeLessThanOrEqual(64);
  });

  it("reads the target of cd with flags or the end-of-options marker", () => {
    expect(possibleDirs("cd -- /workspace/app && python3 gen.py", "/repo")).toContain("/workspace/app");
    expect(possibleDirs("cd -P apps/web && python3 gen.py", "/repo")).toContain("/repo/apps/web");
    expect(possibleDirs("cd -- /workspace/app", "/repo")).not.toContain("/repo/--");
    // `cd -P` alone goes home; the cd on the next line is a separate command.
    expect(possibleDirs("cd -P\ncd /workspace/sibling\npython3 gen.py", "/repo")).toContain("/workspace/sibling");
    // The same parsing decides which project `supabase db push` is checked against.
    expect(effectiveCwd("cd -- apps/web && supabase db push", "/repo")).toBe("/repo/apps/web");
  });

  it("always watches a directory named in the command, however many subshells came before it", () => {
    const subshells = ["a", "b", "c", "d", "e", "f", "g", "h"].map((n) => `(cd apps/${n} && npm test)`).join("; ");
    expect(possibleDirs(`${subshells}; cd apps/web && python3 setup.py`, "/repo")).toContain("/repo/apps/web");
  });

  it("keeps both matches when two renamed findings with the same message differ in severity", async () => {
    const legacy = "create table public.legacy (id int);\n";
    const dir = (name: string) => path.join(project, "apps", name, "supabase", "migrations");
    for (const name of ["a", "b"]) {
      fs.mkdirSync(dir(name), { recursive: true });
      fs.writeFileSync(path.join(dir(name), "20240101000000_legacy.sql"), legacy);
    }
    // apps/a rates the finding high (default); apps/b rates it medium.
    fs.writeFileSync(path.join(project, "apps", "b", "supabase-guardrails.json"), JSON.stringify({ rules: { rls_disabled_in_public: "medium" } }));
    const out = await bashThenPost("python3 renumber.py", () => {
      for (const name of ["b", "a"]) fs.renameSync(path.join(dir(name), "20240101000000_legacy.sql"), path.join(dir(name), "20240101000001_legacy.sql"));
    });
    expect(out).toBeUndefined();
  });

  it("does not report an env file that was already next to a supabase folder the command created", async () => {
    const env = fs.readFileSync(path.join(FIXTURES, "bad", ".env.local"), "utf8");
    const serviceLine = env.split("\n").find((l) => l.startsWith("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY"))!.replace(/ #.*/, "");
    const app = path.join(project, "apps", "web");
    fs.mkdirSync(app, { recursive: true });
    fs.writeFileSync(path.join(app, ".env.local"), `${serviceLine}\n`);
    const out = await bashThenPost("mkdir -p apps/web/supabase/migrations", () => fs.mkdirSync(path.join(app, "supabase", "migrations"), { recursive: true }));
    expect(out).toBeUndefined();
  });

  it("does not report old problems as new when a migration is renamed", async () => {
    fs.writeFileSync(migration("20240101500000_old.sql"), "create table public.legacy (id int);\n");
    const out = await bashThenPost("git mv a b", () => fs.renameSync(migration("20240101500000_old.sql"), migration("20240101500001_old.sql")));
    expect(out).toBeUndefined();
  });

  it("still reports a new problem added to a file while it is renamed", async () => {
    fs.writeFileSync(migration("20240101500000_old.sql"), "create table public.legacy (id int);\n");
    const out = await bashThenPost("python3 rename_and_edit.py", () => {
      fs.rmSync(migration("20240101500000_old.sql"));
      fs.writeFileSync(migration("20240101500001_old.sql"), `create table public.legacy (id int);\n${VULNERABLE}`);
    });
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("public.messages");
    expect(out.reason).not.toContain("public.legacy");
  });

  it("notices a rewrite that keeps the size and the modification time", async () => {
    const file = migration("20240101000000_init.sql");
    // A whole-second timestamp, so restoring it gives exactly the same mtime on every filesystem.
    const stamp = new Date(1_700_000_000_000);
    fs.utimesSync(file, stamp, stamp);
    const st = fs.statSync(file);
    const out = await bashThenPost("cp -p backup.sql supabase/migrations/20240101000000_init.sql", () => {
      const text = fs.readFileSync(file, "utf8").replace("enable row level security", "disable row level security").replace("  id bigint", " id bigint");
      fs.writeFileSync(file, text);
      fs.utimesSync(file, stamp, stamp);
      expect(fs.statSync(file).size).toBe(st.size);
      expect(fs.statSync(file).mtimeMs).toBe(st.mtimeMs);
    });
    expect(out.decision).toBe("block");
  });

  it("uses the project's config when the shell is in a directory outside the project", async () => {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ failOn: "medium" }));
    const payload = JSON.stringify({
      cwd: path.dirname(project),
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: `rm ${project}/supabase/migrations/20240101000000_init.sql` },
      tool_use_id: "toolu_bash_outside",
    });
    // With the default config this medium finding would only ask.
    expect(JSON.parse((await runHook(payload)).stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });

  it("records nothing for Cursor shell calls, which have no post-command check", async () => {
    await runHook(cursorShell("python3 gen.py"));
    const state = path.join(project, ".state");
    const left = fs.readdirSync(state).map((f) => fs.readFileSync(path.join(state, f), "utf8"));
    expect(left.every((text) => text === "")).toBe(true);
  });

  it("re-checks after a command that exits non-zero (PostToolUseFailure)", async () => {
    const id = "toolu_bash_failed";
    const command = "sed -i.bak 's/enable row level security/disable row level security/' supabase/migrations/20240101000000_init.sql && false";
    const payload = (event: string) =>
      JSON.stringify({ cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command }, tool_use_id: id, error: "Exit code 1" });
    expect((await runHook(payload("PreToolUse"))).stdout).toBe("");
    expect(() => execSync(command, { cwd: project, stdio: "ignore" })).toThrow();
    const out = JSON.parse((await runHook(payload("PostToolUseFailure"))).stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("rls_disabled_in_public");
    expect(out.hookSpecificOutput).toEqual({ hookEventName: "PostToolUseFailure", additionalContext: out.reason });
  });

  it("says nothing after a failed command that changed no watched file", async () => {
    const id = "toolu_bash_failed_clean";
    const payload = (event: string) =>
      JSON.stringify({ cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command: "npm test" }, tool_use_id: id });
    await runHook(payload("PreToolUse"));
    expect((await runHook(payload("PostToolUseFailure"))).stdout).toBe("");
  });

  it("still re-checks when PreToolUse answered ask and the user let the command run", async () => {
    const id = "toolu_bash_ask";
    const command = "rm supabase/migrations/20240101000000_init.sql && python3 gen.py";
    const payload = (event: string) =>
      JSON.stringify({ cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command }, tool_use_id: id });
    const pre = JSON.parse((await runHook(payload("PreToolUse"))).stdout);
    expect(pre.hookSpecificOutput.permissionDecision).toBe("ask");
    fs.rmSync(migration("20240101000000_init.sql"));
    fs.writeFileSync(migration("20240102000000_messages.sql"), VULNERABLE);
    const out = JSON.parse((await runHook(payload("PostToolUse"))).stdout);
    expect(out.decision).toBe("block");
    expect(out.reason).toContain("20240102000000_messages.sql");
  });

  it("keeps no snapshot for a command that PreToolUse denied", async () => {
    const id = "toolu_bash_denied";
    const payload = (event: string) =>
      JSON.stringify({ cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command: "supabase db reset --linked" }, tool_use_id: id });
    expect(JSON.parse((await runHook(payload("PreToolUse"))).stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    fs.writeFileSync(migration("20240102000000_messages.sql"), VULNERABLE);
    expect((await runHook(payload("PostToolUse"))).stdout).toBe("");
  });

  it("does nothing without a snapshot from PreToolUse", async () => {
    fs.writeFileSync(migration("20240102000000_messages.sql"), VULNERABLE);
    const r = await runHook(claude("PostToolUse", "Bash", { command: "python3 gen.py" }));
    expect(r.stdout).toBe("");
  });

  it("uses each snapshot once and removes it", async () => {
    const id = "toolu_bash_once";
    const payload = (event: string) =>
      JSON.stringify({ cwd: project, hook_event_name: event, tool_name: "Bash", tool_input: { command: "python3 gen.py" }, tool_use_id: id });
    await runHook(payload("PreToolUse"));
    fs.writeFileSync(migration("20240102000000_messages.sql"), VULNERABLE);
    expect(JSON.parse((await runHook(payload("PostToolUse"))).stdout).decision).toBe("block");
    expect((await runHook(payload("PostToolUse"))).stdout).toBe("");
    const left = fs.readdirSync(path.join(project, ".state")).map((f) => fs.readFileSync(path.join(project, ".state", f), "utf8"));
    expect(left.every((text) => text === "")).toBe(true);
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

describe("Codex CLI PreToolUse", () => {
  function replay(name: string, command?: string, cwd = project) {
    const payload = payloadFixture(`codex-${name}.json`);
    payload.cwd = cwd;
    if (command) payload.tool_input.command = command;
    return runHook(JSON.stringify(payload), { hint: "codex" });
  }

  const file = "supabase/migrations/20260202000000_messages.sql";
  const add = `*** Add File: ${file}\n${VULNERABLE.trim().split("\n").map(line => "+" + line).join("\n")}`;
  const patch = (body: string) => `*** Begin Patch\n${body}\n*** End Patch`;

  it("allows harmless shell commands and edits, even with the same tool id", async () => {
    expect((await replay("bash")).stdout).toBe("");
    expect((await replay("add")).stdout).toBe("");
    fs.mkdirSync(path.join(project, "src"));
    fs.writeFileSync(path.join(project, "src/message.ts"), 'export const message = "ok";\n');
    expect((await replay("update")).stdout).toBe("");
    expect((await replay("bash", "supabase db reset --linked")).decision).toBe("deny");
  });

  it("denies a whole patch and returns the reason and fix", async () => {
    const r = await replay("add", patch(`*** Add File: readme.txt\n+ok\n${add}`));
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    expect(out.permissionDecision).toBe("deny");
    expect(out.permissionDecisionReason).toContain(file);
    expect(out.permissionDecisionReason).toContain("Why it matters");
    expect(out.permissionDecisionReason).toContain("alter table public.messages enable row level security");
  });

  it("uses unchanged lines around multiple hunks without changing disk", async () => {
    fs.writeFileSync(path.join(project, file), FIXED);
    const r = await replay("update", patch(`*** Update File: ${file}
@@ create table public.messages (
-  body text
+  body varchar
@@
-alter table public.messages enable row level security;`));
    expect(r.decision).toBe("deny");
    expect(fs.readFileSync(path.join(project, file), "utf8")).toBe(FIXED);
  });

  it("replays migrations from the same patch together", async () => {
    const next = FIXED.slice(VULNERABLE.length).trim().split("\n").map(line => "+" + line).join("\n");
    const r = await replay("add", patch(`${add}\n*** Add File: supabase/migrations/20260301000000_policy.sql\n${next}`));
    expect(r.decision).toBe("allow");
  });

  it("logs unmatched context and fails open", async () => {
    const logFile = path.join(project, "hook.log");
    const payload = payloadFixture("codex-update.json");
    payload.cwd = project;
    payload.tool_input.command = patch("*** Update File: supabase/config.toml\n@@\n-missing\n+line");
    const r = await runHook(JSON.stringify(payload), { hint: "codex", logFile });
    expect(r.exitCode).toBe(0);
    expect(JSON.parse(r.stdout).systemMessage).toContain("allowed");
    expect(fs.readFileSync(logFile, "utf8")).toContain("context did not match");
  });

  it("warns about deletion without sending ask", async () => {
    const out = JSON.parse((await replay("bash", "rm " + file)).stdout);
    expect(out.systemMessage).toContain("migration_file_deleted");
    expect(out.hookSpecificOutput.additionalContext).toContain("migration_file_deleted");
    expect(out.hookSpecificOutput.permissionDecision).toBeUndefined();
    const deletion = await replay("update", patch("*** Delete File: " + file));
    expect(deletion.decision).toBe("context");
    expect(deletion.stdout).toContain("migration_file_deleted");
  });

  it.each(["execute_sql", "apply_migration"])("checks %s on a named server without local project markers", async tool => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "codex-mcp-"));
    const input = { cwd, hook_event_name: "PreToolUse", tool_name: "mcp__db_dev__" + tool, tool_input: { query: VULNERABLE, name: "example" } };
    expect((await runHook(JSON.stringify(input), { hint: "codex" })).decision).toBe("deny");
  });

  const medium = "create function public.f() returns int language sql security definer as $$ select 1 $$;";
  const functionPatch = `*** Add File: ${file}\n+${medium}`;

  it("sends new medium findings to the agent without blocking", async () => {
    const r = await replay("add", patch(functionPatch));
    expect(r.decision).toBe("context");
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    expect(out.permissionDecision).toBeUndefined();
    expect(out.additionalContext).toContain("function_search_path_mutable");
    expect(out.additionalContext).toContain(file);
  });

  it("keeps medium warnings alongside a deletion and gives a high finding priority", async () => {
    const both = await replay("add", patch(`*** Delete File: supabase/migrations/old.sql\n${functionPatch}`));
    const context = JSON.parse(both.stdout).hookSpecificOutput.additionalContext;
    expect(context).toContain("migration_file_deleted");
    expect(context).toContain("function_search_path_mutable");
    expect((await replay("add", patch(`${add}\n+${medium}`))).decision).toBe("deny");
  });

  it("skips old medium findings even if they move and reports a new one in the same file", async () => {
    fs.writeFileSync(path.join(project, file), medium + "\n");
    const edit = `*** Update File: ${file}\n@@\n+-- heading\n ${medium}`;
    expect((await replay("update", patch(edit))).stdout).toBe("");
    const next = await replay("update", patch(edit + "\n+" + medium.replace("f()", "g()")));
    expect(JSON.parse(next.stdout).hookSpecificOutput.additionalContext.match(/function_search_path_mutable/g)).toHaveLength(1);
  });

  it("does not send low findings", async () => {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ rules: { function_search_path_mutable: "low" } }));
    expect((await replay("add", patch(functionPatch))).stdout).toBe("");
  });

  for (const tool of ["apply_patch", "Bash"]) {
    for (const source of ["baseline", "config"]) {
      it(`uses the Git root for ${source} from a subfolder with ${tool}`, async () => {
        const cwd = path.join(project, "supabase/migrations");
        const abs = path.join(project, file);
        if (source === "config") fs.writeFileSync(path.join(project, ".git"), "gitdir: ../worktrees/example");
        else fs.mkdirSync(path.join(project, ".git"));
        fs.writeFileSync(abs, VULNERABLE);
        const run = (dir: string) => tool === "Bash"
          ? replay("bash", "supabase db push", dir)
          : replay("update", patch(`*** Update File: ${path.relative(dir, abs)}\n@@\n+-- unrelated`), dir);
        const before = await run(cwd);
        expect(before.decision).toBe("deny");
        if (source === "baseline") {
          const { findings } = await runCheck({ cwd: project, sqlFiles: [abs], otherFiles: [] });
          fs.writeFileSync(path.join(project, ".supabase-guardrails-baseline.json"), JSON.stringify({ findings }));
        } else {
          fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ rules: { rls_disabled_in_public: "off" } }));
        }
        expect((await run(project)).decision).toBe("allow");
        expect((await run(cwd)).decision).toBe("allow");
        expect(before.stdout).toContain(file);
      });
    }
  }

  it.each(["", "echo ready && "])("checks apply_patch delivered inside Bash after %s", async prefix => {
    const command = `${prefix}apply_patch <<'EOF'\n${patch(add)}\nEOF`;
    const r = await replay("bash", command);
    expect(r.decision).toBe("deny");
    expect(r.stdout).toContain("rls_disabled_in_public");
  });

  it("uses the actual migration for a relative shell write from the migrations folder", async () => {
    fs.mkdirSync(path.join(project, ".git"));
    const abs = path.join(project, file);
    const dir = path.dirname(abs);
    const command = `cat > ${path.basename(file)} <<'SQL'\n${VULNERABLE}\nSQL`;
    const denied = await replay("bash", command, dir);
    expect(denied.decision).toBe("deny");
    expect(denied.stdout).toContain(file);
    fs.writeFileSync(abs, VULNERABLE);
    const { findings } = await runCheck({ cwd: project, sqlFiles: [abs], otherFiles: [] });
    fs.writeFileSync(path.join(project, ".supabase-guardrails-baseline.json"), JSON.stringify({ findings }));
    expect((await replay("bash", command, dir)).decision).toBe("allow");
  });

  it("uses the session folder as the root outside Git", async () => {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ rules: { rls_disabled_in_public: "off" } }));
    const dir = path.join(project, "supabase/migrations");
    const result = await replay("add", patch(add.replace(file, path.basename(file))), dir);
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain(path.basename(file));
    expect(result.stdout).not.toContain("supabase/migrations/");
  });

  it("resolves shell patches from cwd and tolerates incomplete input", async () => {
    fs.mkdirSync(path.join(project, ".git"));
    const cwd = path.join(project, "supabase");
    const command = `cd migrations && apply_patch <<"PATCH"\n${patch(functionPatch.replace(file, path.basename(file)))}\nPATCH`;
    const result = await replay("bash", command, cwd);
    expect(JSON.parse(result.stdout).hookSpecificOutput.additionalContext).toContain(file);
    expect((await replay("bash", command.slice(0, -5), cwd)).stdout).toBe("");
    expect((await replay("bash", command + "\nsupabase db reset --linked", cwd)).decision).toBe("deny");
  });

  const view = "create view public.message_view as select * from public.messages;";
  const enable = "alter table public.messages enable row level security;";
  const later = "supabase/migrations/20260203000000_secure.sql";

  it.each(["edit", "delete"])("reports newly unprotected tables in untouched migrations after %s", async kind => {
    fs.writeFileSync(path.join(project, file), VULNERABLE);
    fs.writeFileSync(path.join(project, later), enable);
    const body = kind === "edit" ? `*** Update File: ${later}\n@@\n-${enable}\n+-- revised` : `*** Delete File: ${later}`;
    const result = await replay("update", patch(body));
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("rls_disabled_in_public");
    expect(result.stdout).toContain(file);
    if (kind === "delete") expect(result.stdout).toContain("migration_file_deleted");
  });

  it("does not block an unrelated patch for old findings in another file", async () => {
    fs.writeFileSync(path.join(project, file), VULNERABLE);
    expect((await replay("add", patch(`*** Add File: ${later}\n+-- unrelated`))).stdout).toBe("");
  });

  it("keeps deletion advice when another file blocks the patch", async () => {
    const result = await replay("add", patch(`*** Delete File: ${later}\n${add}`));
    expect(result.decision).toBe("deny");
    expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecisionReason).toContain("migration_file_deleted");
  });

  it("distinguishes a migration rename from removal", async () => {
    fs.writeFileSync(path.join(project, file), FIXED);
    const move = (to: string) => replay("update", patch(`*** Update File: ${file}\n*** Move to: ${to}\n@@\n+-- moved`));
    expect((await move(later)).stdout).toBe("");
    expect((await move("archive.sql")).stdout).toContain("migration_file_deleted");
  });

  it.each(["@@\n-old\n+new\n ", "@@\n+footer\n@@\n-old\n+new"])("checks remaining files after a valid hunk %s", async hunk => {
    fs.writeFileSync(path.join(project, "example.txt"), "old\n");
    const result = await replay("update", patch(`*** Update File: example.txt\n${hunk}\n${add}`));
    expect(result.decision).toBe("deny");
  });

  it("queues anchored additions at EOF and searches for later edits after the anchor", () => {
    const name = path.join(project, "example.txt");
    fs.writeFileSync(name, "first\nheader\nfirst\nlast\n");
    const input = patch("*** Update File: example.txt\n@@ header\n+footer\n@@\n-first\n+changed");
    expect(patchFiles(input, project, project).files.get(name)).toBe("first\nheader\nchanged\nlast\nfooter\n");
  });

  it("skips paths outside the checkout without losing the other checks", async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "external-"));
    fs.writeFileSync(path.join(outside, "example.sql"), "outside\n");
    fs.symlinkSync(outside, path.join(project, "linked"), "dir");
    for (const name of [path.join(outside, "example.sql"), path.relative(project, path.join(outside, "example.sql")), "linked/example.sql"]) {
      const result = await replay("update", patch(`*** Update File: ${name}\n@@\n-nonexistent\n+text\n${add}`));
      expect(result.decision).toBe("deny");
      expect(result.stdout).not.toContain("example.sql");
    }
  });

  it.each([">>", "tee -a"])("preserves the migration before a shell append with %s", async operator => {
    fs.mkdirSync(path.join(project, ".git"));
    fs.writeFileSync(path.join(project, file), FIXED);
    const cmd = operator === ">>" ? `cat >> ${file}` : `tee -a ${file}`;
    const result = await replay("bash", `${cmd} <<'SQL'\n${view}\nSQL`);
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("security_definer_view");
    expect((await replay("bash", `cat > ${file} <<'SQL'\n${view}\nSQL`)).decision).toBe("context");
  });

  function nestedApp() {
    fs.mkdirSync(path.join(project, ".git"));
    const dir = path.join(project, "apps/web");
    fs.mkdirSync(path.join(dir, "supabase/migrations"), { recursive: true });
    fs.writeFileSync(path.join(dir, "supabase-guardrails.json"), "{}");
    return dir;
  }

  it("honors an app-local baseline while displaying repo-relative paths", async () => {
    const cwd = nestedApp();
    const abs = path.join(cwd, file);
    fs.writeFileSync(abs, VULNERABLE);
    const { findings } = await runCheck({ cwd, sqlFiles: [abs], otherFiles: [] });
    expect((await replay("bash", "supabase db push", cwd)).stdout).toContain("apps/web/" + file);
    fs.writeFileSync(path.join(cwd, ".supabase-guardrails-baseline.json"), JSON.stringify({ findings }));
    expect((await replay("bash", "supabase db push", cwd)).decision).toBe("allow");
    expect((await replay("update", patch(`*** Update File: ${file}\n@@\n+-- unrelated`), cwd)).decision).toBe("allow");
  });

  function mcp(cwd: string, query: string, tool = "execute_sql") {
    return runHook(JSON.stringify({ cwd, hook_event_name: "PreToolUse", tool_name: "mcp__dev__" + tool, tool_input: { query } }), { hint: "codex" });
  }

  it("respects app config on MCP calls and handles ask and low thresholds", async () => {
    const cwd = nestedApp();
    expect((await mcp(cwd, medium)).decision).toBe("context");
    const config = path.join(cwd, "supabase-guardrails.json");
    fs.writeFileSync(config, JSON.stringify({ rules: { function_search_path_mutable: "off" } }));
    expect((await mcp(cwd, medium)).stdout).toBe("");
    fs.writeFileSync(config, JSON.stringify({ failOn: "low", rules: { function_search_path_mutable: "low" } }));
    expect((await mcp(cwd, medium)).decision).toBe("deny");
  });

  it("honors a low-only MCP denial", async () => {
    fs.writeFileSync(path.join(project, "supabase-guardrails.json"), JSON.stringify({ failOn: "low", rules: { function_search_path_mutable: "low" } }));
    const result = await mcp(project, medium);
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("[LOW]");
    expect(result.stdout).not.toContain("high-severity");
  });

  it("uses the nearest migration history for MCP from an app subdirectory", async () => {
    const cwd = nestedApp();
    fs.writeFileSync(path.join(cwd, file), FIXED);
    const result = await mcp(path.join(cwd, "supabase"), view, "apply_migration");
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("security_definer_view");
  });

  it("follows cd on a new line before a patch", async () => {
    const cwd = nestedApp();
    fs.writeFileSync(path.join(cwd, "supabase-guardrails.json"), JSON.stringify({ rules: { rls_disabled_in_public: "off" } }));
    const result = await replay("bash", `echo ready\ncd apps/web\napply_patch <<'EOF'\n${patch(add)}\nEOF`);
    expect(result.stdout).toBe("");
  });

  it("checks hosted MCP migrations even when the nested app disables its local API", async () => {
    const cwd = nestedApp();
    fs.writeFileSync(path.join(cwd, "supabase/config.toml"), "[api]\nenabled = false\n");
    const result = await mcp(cwd, VULNERABLE, "apply_migration");
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("rls_disabled_in_public");
  });

  it("checks migrations in a patch that replaces a file with a directory", async () => {
    fs.writeFileSync(path.join(project, "scripts"), "old");
    const body = `*** Delete File: scripts\n*** Add File: scripts/setup.sh\n+echo ready\n${add}`;
    const result = await replay("add", patch(body));
    expect(result.decision).toBe("deny");
    expect(result.stdout).toContain("rls_disabled_in_public");
  });
});

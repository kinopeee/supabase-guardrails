import { execFileSync, spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURES } from "./helpers";

const CLI = path.join(__dirname, "..", "dist", "cli.cjs");

function cli(args: string[], cwd: string, input?: string, env: Record<string, string> = {}) {
  const started = performance.now();
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, input, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: "", GITHUB_WORKSPACE: "", ...env } });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, ms: performance.now() - started };
}

function copyFixture(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `sbg-${name}-`));
  fs.cpSync(path.join(FIXTURES, name), dir, { recursive: true });
  return dir;
}

describe("CLI (bundled dist/cli.cjs)", () => {
  it("exits 1 on the bad fixture and 0 on the good one", () => {
    expect(cli(["check"], path.join(FIXTURES, "bad")).code).toBe(1);
    expect(cli(["check"], path.join(FIXTURES, "good")).code).toBe(0);
  });

  it("emits GitHub annotations with file and line", () => {
    const r = cli(["check", "--format", "github"], path.join(FIXTURES, "bad"));
    expect(r.stdout).toMatch(/^::error file=supabase\/migrations\/20240101000000_todos_without_rls\.sql,line=3,title=HIGH rls_disabled_in_public::/m);
    expect(r.stdout).toMatch(/^::warning file=.*update_without_where/m);
  });

  it("makes annotation paths relative to GITHUB_WORKSPACE, so they attach to files in the PR", () => {
    const r = cli(["check", "--format", "github"], path.join(FIXTURES, "bad"), undefined, { GITHUB_WORKSPACE: path.join(FIXTURES, "..", "..") });
    expect(r.stdout).toMatch(/^::error file=test\/fixtures\/bad\/supabase\/migrations\/20240101000000_todos_without_rls\.sql,line=3,/m);
  });

  it("writes a job summary when GITHUB_STEP_SUMMARY is set", () => {
    const summary = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sbg-sum-")), "summary.md");
    cli(["check", "--format", "github"], path.join(FIXTURES, "bad"), undefined, { GITHUB_STEP_SUMMARY: summary });
    const md = fs.readFileSync(summary, "utf8");
    expect(md).toContain("supabase db advisors");
    expect(md).toContain("rls_disabled_in_public");
  });

  it("baseline mode hides existing findings and still reports new ones", () => {
    const dir = copyFixture("bad");
    expect(cli(["baseline"], dir).code).toBe(0);
    expect(cli(["check"], dir).code).toBe(0);
    fs.writeFileSync(path.join(dir, "supabase", "migrations", "20240201000000_new.sql"), "create table public.payments (id int);\n");
    const r = cli(["check", "--format", "json"], dir);
    expect(r.code).toBe(1);
    const active = JSON.parse(r.stdout).findings.filter((f: any) => !f.baselined && !f.ignored);
    expect(active.map((f: any) => f.ruleId)).toEqual(["rls_disabled_in_public"]);
  });

  it("baseline survives unrelated line shifts", () => {
    const dir = copyFixture("bad");
    cli(["baseline"], dir);
    const file = path.join(dir, "supabase", "migrations", "20240105000000_destructive_cleanup.sql");
    fs.writeFileSync(file, `-- a new comment line\n\n${fs.readFileSync(file, "utf8")}`);
    expect(cli(["check"], dir).code).toBe(0);
  });

  it("explains a rule", () => {
    const r = cli(["explain", "rls_disabled_in_public"], os.tmpdir());
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Row Level Security");
  });

  it("answers a hook call in well under a second", () => {
    const dir = copyFixture("good");
    const payload = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      cwd: dir,
      tool_input: { file_path: path.join(dir, "supabase/migrations/20240301000000_x.sql"), content: "drop table public.todos;" },
    });
    const r = cli(["hook", "claude"], dir, payload);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
    expect(r.ms).toBeLessThan(1000);
  });
});

function git(args: string[], cwd: string): void {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
}

function commitAll(dir: string): void {
  git(["init", "-q"], dir);
  git(["add", "-A"], dir);
  git(["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "init"], dir);
}

function cloneProject(dir: string): string {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-clone-"));
  const clone = path.join(parent, "clone");
  git(["clone", "-q", `file://${dir}`, clone], parent);
  return clone;
}

function cursorWritePayload(root: string, content: string): string {
  return JSON.stringify({
    cursor_version: "1.0.0",
    hook_event_name: "preToolUse",
    tool_name: "Write",
    tool_use_id: `test-${Date.now()}-${Math.random()}`,
    workspace_roots: [root],
    tool_input: { file_path: path.join(root, "supabase/migrations/20240301000000_x.sql"), content },
  });
}

function runHookCommand(root: string, input: string) {
  const command = JSON.parse(fs.readFileSync(path.join(root, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse[0].command;
  const started = performance.now();
  const r = spawnSync(command, { cwd: root, input, encoding: "utf8", shell: true, env: { ...process.env, SUPABASE_GUARDRAILS_STATE_DIR: path.join(root, ".state") } });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, ms: performance.now() - started };
}

describe("init", () => {
  it("adds hooks, rules and CI, and is idempotent", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, ".cursor"));
    fs.writeFileSync(path.join(dir, ".cursor", "hooks.json"), JSON.stringify({ version: 1, hooks: { stop: [{ command: "./notify.sh" }] } }));
    fs.writeFileSync(path.join(dir, "AGENTS.md"), "# My app\n\nUse pnpm.\n");

    expect(cli(["init"], dir).code).toBe(0);
    expect(cli(["init"], dir).code).toBe(0);

    const cursor = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8"));
    expect(cursor.hooks.stop).toEqual([{ command: "./notify.sh" }]);
    expect(cursor.hooks.preToolUse).toHaveLength(1);
    expect(cursor.hooks.preToolUse[0].command).toBe("node .supabase-guardrails/hook.cjs hook cursor");
    expect(cursor.hooks.beforeShellExecution).toHaveLength(1);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "hook.cjs"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "libpg-query.wasm"))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(dir, ".supabase-guardrails", "version.json"), "utf8")).version).toBeTruthy();

    const claude = JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8"));
    expect(claude.hooks.PreToolUse).toHaveLength(1);
    expect(claude.hooks.PreToolUse[0].hooks[0].command).toContain("hook claude");
    expect(claude.hooks.PostToolUse[0].matcher).toBe("Write|Edit|MultiEdit|Bash");
    expect(claude.hooks.PostToolUseFailure).toHaveLength(1);
    expect(claude.hooks.PostToolUseFailure[0].matcher).toBe("Bash");

    const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
    expect(agents.startsWith("# My app")).toBe(true);
    expect(agents.match(/supabase-guardrails:start/g)).toHaveLength(1);
    expect(fs.existsSync(path.join(dir, ".cursor", "rules", "supabase-db-safety.mdc"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".github", "workflows", "supabase-guardrails.yml"))).toBe(true);
  });

  it("upgrades the PostToolUse matcher written by an older version, but not an edited one", () => {
    const dir = copyFixture("good");
    const settings = path.join(dir, ".claude", "settings.json");
    const write = (matcher: string) => {
      fs.mkdirSync(path.dirname(settings), { recursive: true });
      fs.writeFileSync(settings, JSON.stringify({ hooks: { PostToolUse: [{ matcher, hooks: [{ type: "command", command: "npx --yes supabase-guardrails@0.1.0 hook claude" }] }] } }));
    };
    const matcherAfterInit = () => {
      expect(cli(["init", "--claude"], dir).code).toBe(0);
      return JSON.parse(fs.readFileSync(settings, "utf8")).hooks.PostToolUse.map((m: any) => m.matcher);
    };
    write("Write|Edit|MultiEdit");
    expect(matcherAfterInit()).toEqual(["Write|Edit|MultiEdit|Bash"]);
    expect(JSON.parse(fs.readFileSync(settings, "utf8")).hooks.PostToolUseFailure[0].matcher).toBe("Bash");
    write("Write");
    expect(matcherAfterInit()).toEqual(["Write"]);
  });

  it("keeps the user's own hook on its old matcher when it shares a group with ours", () => {
    const dir = copyFixture("good");
    const settings = path.join(dir, ".claude", "settings.json");
    const ours = { type: "command", command: "npx --yes supabase-guardrails@0.1.0 hook claude" };
    const theirs = { type: "command", command: "./format.sh" };
    fs.mkdirSync(path.dirname(settings), { recursive: true });
    fs.writeFileSync(settings, JSON.stringify({ hooks: { PostToolUse: [{ matcher: "Write|Edit|MultiEdit", hooks: [ours, theirs] }] } }));
    expect(cli(["init", "--claude"], dir).code).toBe(0);
    expect(cli(["init", "--claude"], dir).code).toBe(0);
    const post = JSON.parse(fs.readFileSync(settings, "utf8")).hooks.PostToolUse;
    expect(post).toHaveLength(2);
    expect(post[0]).toEqual({ matcher: "Write|Edit|MultiEdit", hooks: [theirs] });
    expect(post[1].matcher).toBe("Write|Edit|MultiEdit|Bash");
    expect(post[1].hooks).toHaveLength(1);
    expect(post[1].hooks[0].type).toBe("command");
    expect(post[1].hooks[0].command).toBe('node "$CLAUDE_PROJECT_DIR"/.supabase-guardrails/hook.cjs hook claude');
  });

  it("replaces the vendored checker when init runs again", () => {
    const dir = copyFixture("good");
    expect(cli(["init"], dir).code).toBe(0);
    const vendored = path.join(dir, ".supabase-guardrails", "cli.cjs");
    fs.writeFileSync(vendored, "old version");
    commitAll(dir);
    const updated = cli(["init"], dir);
    expect(updated.code).toBe(0);
    expect(updated.stdout).toContain('commit -m "Add database guardrails" -- .supabase-guardrails/cli.cjs');
    expect(fs.readFileSync(vendored)).toEqual(fs.readFileSync(CLI));
  });

  it("works in a fresh git clone without node_modules", () => {
    const source = copyFixture("good");
    expect(cli(["init"], source).code).toBe(0);
    commitAll(source);
    const clone = cloneProject(source);
    expect(fs.existsSync(path.join(clone, "node_modules"))).toBe(false);

    const bad = runHookCommand(clone, cursorWritePayload(clone, "create table public.x (id int);\n"));
    expect(bad.code).toBe(0);
    expect(JSON.parse(bad.stdout).permission).toBe("deny");
    expect(bad.ms).toBeLessThan(1000);

    const fixed = `create table public.x (id int);
alter table public.x enable row level security;
create policy "read x" on public.x for select to authenticated using (true);
`;
    const good = runHookCommand(clone, cursorWritePayload(clone, fixed));
    expect(JSON.parse(good.stdout)).toEqual({ permission: "allow" });
  });

  it("allows the write but tells the agent when the vendored checker is missing", () => {
    const source = copyFixture("good");
    cli(["init"], source);
    commitAll(source);
    const clone = cloneProject(source);
    const cliFile = path.join(clone, ".supabase-guardrails", "cli.cjs");
    const backup = `${cliFile}.off`;
    fs.renameSync(cliFile, backup);
    const r = runHookCommand(clone, cursorWritePayload(clone, "create table public.x (id int);\n"));
    expect(r.code).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.permission).toBe("allow");
    expect(out.agent_message).toContain("supabase-guardrails is not running");
    expect(out.agent_message).toContain("Reason:");
    expect(out.agent_message).toContain("Fix:");
  });

  it("doctor passes in a committed fresh clone and reports missing or untracked files", () => {
    const source = copyFixture("good");
    cli(["init"], source);
    commitAll(source);
    const clone = cloneProject(source);
    const ok = cli(["doctor"], clone);
    expect(ok.code).toBe(0);
    expect(ok.stdout).toContain("doctor: no problems found");

    fs.rmSync(path.join(clone, ".supabase-guardrails", "libpg-query.wasm"));
    const missing = cli(["doctor"], clone);
    expect(missing.code).toBe(1);
    expect(missing.stdout).toContain(".supabase-guardrails/libpg-query.wasm is missing");
    expect(missing.stdout).toContain("Fix:");
    fs.writeFileSync(path.join(clone, ".supabase-guardrails", "libpg-query.wasm"), fs.readFileSync(path.join(source, ".supabase-guardrails", "libpg-query.wasm")));

    git(["rm", "-q", "--cached", ".cursor/hooks.json"], clone);
    const untracked = cli(["doctor"], clone);
    expect(untracked.code).toBe(1);
    expect(untracked.stdout).toContain(".cursor/hooks.json is not tracked by git");
  });

  it("groups untracked files as a next step only during init", () => {
    const dir = copyFixture("good");
    git(["init", "-q"], dir);
    const init = cli(["init"], dir);
    expect(init.code).toBe(0);
    expect(init.stdout).not.toContain("is not tracked by git");
    expect(init.stdout.match(/Next: commit these files so hooks work in a fresh clone:/g)).toHaveLength(1);
    expect(init.stdout).toContain('commit -m "Add database guardrails" -- .claude/settings.json .cursor/hooks.json .supabase-guardrails/cli.cjs');

    const doctor = cli(["doctor"], dir);
    expect(doctor.code).toBe(1);
    expect(doctor.stdout).toContain(".cursor/hooks.json is not tracked by git");
  });

  it("shell-quotes custom launcher paths in the grouped commit command", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "scripts", "supabase-guardrails-$(id).cjs"), "// custom launcher\n");
    git(["init", "-q"], dir);
    const r = cli(["init", "--cursor", "--no-vendor", "--hook-command", "node scripts/supabase-guardrails-$(id).cjs"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("add -- .cursor/hooks.json 'scripts/supabase-guardrails-$(id).cjs'");
  });

  it("commits only the listed files and leaves unrelated changes staged", () => {
    const dir = copyFixture("good");
    git(["init", "-q"], dir);
    const launcher = "supabase-guardrails custom.cjs";
    fs.writeFileSync(path.join(dir, launcher), "// custom launcher\n");
    fs.writeFileSync(path.join(dir, "unrelated.txt"), "staged");
    git(["add", "unrelated.txt"], dir);

    const args = ["init", "--cursor", "--no-vendor", "--hook-command", `node "${launcher}"`];
    expect(cli(args, dir).code).toBe(0);
    git(["add", ".cursor/hooks.json"], dir);
    const init = cli(args, dir);
    expect(init.code).toBe(0);
    const command = init.stdout.match(/^Next: .*fresh clone: (.+)$/m)?.[1];
    expect(command).toBeDefined();
    execFileSync("sh", ["-c", command!], {
      cwd: dir,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com",
        GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com",
      },
    });
    const names = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim().split("\n");
    expect(names("ls-tree", "-r", "--name-only", "HEAD")).toEqual([".cursor/hooks.json", launcher]);
    expect(names("diff", "--cached", "--name-only")).toEqual(["unrelated.txt"]);
  });

  it("warns when .gitignore ignores the vendored hook files", () => {
    const dir = copyFixture("good");
    fs.writeFileSync(path.join(dir, ".gitignore"), ".supabase-guardrails/\n");
    const r = cli(["init"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("Warning: .gitignore ignores .supabase-guardrails/");
    expect(r.stdout).toContain("FAIL .gitignore ignores .supabase-guardrails/");
  });

  it("upgrades a legacy node_modules hook command and keeps its arguments", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, ".cursor"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, ".cursor", "hooks.json"),
      JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: "node node_modules/supabase-guardrails/dist/cli.cjs hook cursor --log hook.log", matcher: "Write" }] } }),
    );
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe("node .supabase-guardrails/hook.cjs hook cursor --log hook.log");
  });

  it("--no-vendor installs the launcher without the checker body, and the launcher explains the missing body", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor", "--no-vendor"], dir).code).toBe(0);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "hook.cjs"))).toBe(true);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(false);
    const r = runHookCommand(dir, cursorWritePayload(dir, "create table public.x (id int);\n"));
    const out = JSON.parse(r.stdout);
    expect(out.permission).toBe("allow");
    expect(out.agent_message).toContain("npm install");
  });

  it("returns an allow decision with a visible reason for Claude Code when the checker is missing", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--claude", "--no-vendor"], dir).code).toBe(0);
    const payload = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      tool_use_id: "missing-claude",
      cwd: dir,
      tool_input: { file_path: path.join(dir, "supabase/migrations/20240301000000_x.sql"), content: "create table public.x (id int);" },
    });
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8")).hooks.PreToolUse[0].hooks[0].command;
    const r = spawnSync(command, { cwd: dir, input: payload, encoding: "utf8", shell: true, env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.systemMessage).toContain("supabase-guardrails is not running");
    expect(out.hookSpecificOutput.permissionDecision).toBe("allow");
    expect(out.hookSpecificOutput.permissionDecisionReason).toContain("Fix:");
  });

  it("does not explicitly approve a Claude Bash command when the checker is missing", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--claude", "--no-vendor"], dir).code).toBe(0);
    const payload = JSON.stringify({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_use_id: "missing-claude-bash",
      cwd: dir,
      tool_input: { command: "echo test" },
    });
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8")).hooks.PreToolUse[0].hooks[0].command;
    const r = spawnSync(command, { cwd: dir, input: payload, encoding: "utf8", shell: true, env: { ...process.env, CLAUDE_PROJECT_DIR: dir } });
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect(out.systemMessage).toContain("supabase-guardrails is not running");
    expect(out.hookSpecificOutput).toBeUndefined();
  });

  it("uses a hoisted node_modules checker with --no-vendor", () => {
    const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-hoisted-"));
    const dir = path.join(workspace, "apps", "app");
    fs.mkdirSync(dir, { recursive: true });
    fs.cpSync(path.join(FIXTURES, "good"), dir, { recursive: true });
    expect(cli(["init", "--cursor", "--no-vendor"], dir).code).toBe(0);
    const dist = path.join(workspace, "node_modules", "supabase-guardrails", "dist");
    fs.mkdirSync(dist, { recursive: true });
    for (const name of ["cli.cjs", "libpg-query.wasm"]) fs.copyFileSync(path.join(__dirname, "..", "dist", name), path.join(dist, name));
    const r = runHookCommand(dir, cursorWritePayload(dir, "create table public.x (id int);\n"));
    expect(JSON.parse(r.stdout).permission).toBe("deny");
  });

  it("leaves a compound custom shell hook unchanged instead of rewriting part of it", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, ".cursor"), { recursive: true });
    const original = "echo prepare && node node_modules/supabase-guardrails/dist/cli.cjs hook cursor --log hook.log";
    fs.writeFileSync(
      path.join(dir, ".cursor", "hooks.json"),
      JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: original, matcher: "Write" }] } }),
    );
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe(original);
  });

  it("--no-vendor removes a previously vendored checker", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(true);
    expect(cli(["init", "--cursor", "--no-vendor"], dir).code).toBe(0);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(false);
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "libpg-query.wasm"))).toBe(false);
  });

  it("upgrades a quoted legacy node_modules hook command", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, ".cursor"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, ".cursor", "hooks.json"),
      JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: 'node "node_modules/supabase-guardrails/dist/cli.cjs" hook cursor --log hook.log', matcher: "Write" }] } }),
    );
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe("node .supabase-guardrails/hook.cjs hook cursor --log hook.log");
  });

  it("--no-vendor moves direct vendored checker hooks back to the launcher", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const settings = path.join(dir, ".cursor", "hooks.json");
    const hooks = JSON.parse(fs.readFileSync(settings, "utf8"));
    hooks.hooks.preToolUse[0].command = "node .supabase-guardrails/cli.cjs hook cursor";
    fs.writeFileSync(settings, JSON.stringify(hooks));
    expect(cli(["init", "--cursor", "--no-vendor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(settings, "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe("node .supabase-guardrails/hook.cjs hook cursor");
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(false);
  });

  it("does not rewrite a hook that uses a shared vendored checker outside the project", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, ".cursor"), { recursive: true });
    const original = "node /opt/shared/.supabase-guardrails/cli.cjs hook cursor";
    fs.writeFileSync(
      path.join(dir, ".cursor", "hooks.json"),
      JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: original, matcher: "Write" }] } }),
    );
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe(original);
  });

  it("--no-vendor moves an absolute project vendored checker hook back to the launcher", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    const settings = path.join(dir, ".cursor", "hooks.json");
    const hooks = JSON.parse(fs.readFileSync(settings, "utf8"));
    hooks.hooks.preToolUse[0].command = `node ${path.join(dir, ".supabase-guardrails", "cli.cjs")} hook cursor`;
    fs.writeFileSync(settings, JSON.stringify(hooks));
    expect(cli(["init", "--cursor", "--no-vendor"], dir).code).toBe(0);
    const command = JSON.parse(fs.readFileSync(settings, "utf8")).hooks.preToolUse[0].command;
    expect(command).toBe("node .supabase-guardrails/hook.cjs hook cursor");
    expect(fs.existsSync(path.join(dir, ".supabase-guardrails", "cli.cjs"))).toBe(false);
  });

  it("doctor reports an untracked direct node launcher", () => {
    const dir = copyFixture("good");
    fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
    fs.writeFileSync(path.join(dir, "scripts", "supabase-guardrails-hook.cjs"), "// custom launcher\n");
    expect(cli(["init", "--cursor", "--hook-command", "node scripts/supabase-guardrails-hook.cjs"], dir).code).toBe(0);
    git(["init", "-q"], dir);
    git(["add", ".cursor/hooks.json"], dir);
    git(["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "hooks"], dir);
    const r = cli(["doctor"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("scripts/supabase-guardrails-hook.cjs is not tracked by git");
  });

  it("doctor accepts a Cursor-only setup beside unrelated Claude settings", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".claude", "settings.json"), JSON.stringify({ permissions: { allow: ["Bash"] } }));
    commitAll(dir);
    const r = cli(["doctor"], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("doctor: no problems found");
  });

  it("doctor reports malformed JSON in a second hook settings file", () => {
    const dir = copyFixture("good");
    expect(cli(["init", "--cursor"], dir).code).toBe(0);
    fs.mkdirSync(path.join(dir, ".claude"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".claude", "settings.json"), "{");
    commitAll(dir);
    const r = cli(["doctor"], dir);
    expect(r.code).toBe(1);
    expect(r.stdout).toContain(".claude/settings.json is not valid JSON");
  });
});

it("installs Codex alone once and explains trust in init and doctor", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codex-init-"));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  fs.mkdirSync(path.join(dir, ".codex"));
  const file = path.join(dir, ".codex/hooks.json");
  const existing = { hooks: [{ type: "command", command: "echo hello" }] };
  fs.writeFileSync(file, JSON.stringify({ hooks: { PreToolUse: [existing] } }));
  const output = cli(["init", "--codex"], dir).stdout;
  expect(output).toContain("/hooks");
  expect(output).toContain("Cursor Cloud Agents");
  expect(output).toContain("Codex cloud cannot");
  expect(cli(["init", "--codex"], dir).stdout).toContain("/hooks");
  const hooks = JSON.parse(fs.readFileSync(file, "utf8")).hooks.PreToolUse;
  expect(hooks).toHaveLength(2);
  expect(hooks[0]).toEqual(existing);
  const command = hooks[1].hooks[0].command;
  expect(command).toContain(".supabase-guardrails/hook.cjs hook codex");
  expect(output.split("\n").filter(line => line.startsWith("Hooks run:"))).toEqual([`Hooks run: ${command}`]);
  const subdir = path.join(dir, "nested");
  fs.mkdirSync(subdir);
  const input = JSON.stringify({ cwd: subdir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "supabase db reset --linked" } });
  const result = execFileSync("sh", ["-c", command], { cwd: subdir, input, encoding: "utf8" });
  expect(JSON.parse(result).hookSpecificOutput.permissionDecision).toBe("deny");
  for (const tool of ["Bash", "apply_patch", "mcp__db__execute_sql", "mcp__other__apply_migration"]) {
    expect(tool).toMatch(new RegExp(hooks[1].matcher));
  }
  expect(fs.existsSync(path.join(dir, "AGENTS.md"))).toBe(false);
  execFileSync("git", ["add", "."], { cwd: dir });
  const doctor = cli(["doctor"], dir);
  expect(doctor.code).toBe(0);
  expect(doctor.stdout).toContain("cannot verify trust");
});

it("runs the generated Codex hook at the project root outside Git", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codex without git "));
  cli(["init", "--codex"], dir);
  const config = JSON.parse(fs.readFileSync(path.join(dir, ".codex/hooks.json"), "utf8"));
  const command = config.hooks.PreToolUse[0].hooks[0].command;
  const input = JSON.stringify({ cwd: dir, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command: "supabase db reset --linked" } });
  const result = spawnSync("sh", ["-c", command], { cwd: dir, input, encoding: "utf8" });
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
});

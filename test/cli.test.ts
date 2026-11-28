import { spawnSync } from "node:child_process";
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

  it("stops with the file name when supabase-guardrails.json is broken", () => {
    const dir = copyFixture("good");
    fs.writeFileSync(path.join(dir, "supabase-guardrails.json"), "{ not json");
    const r = cli(["check"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr).toMatch(/supabase-guardrails\.json could not be read/);
  });

  it("stops on a setting that would otherwise turn failing off", () => {
    // With "never" or a mistyped rule level nothing would rank as failing, and the bad fixture would pass.
    for (const config of [{ failOn: "never" }, { rules: { rls_disabled_in_public: "hihg" } }, []]) {
      const dir = copyFixture("bad");
      fs.writeFileSync(path.join(dir, "supabase-guardrails.json"), JSON.stringify(config));
      const r = cli(["check"], dir);
      expect(r.code).toBe(2);
      expect(r.stderr).toMatch(/supabase-guardrails\.json/);
    }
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
    expect(cursor.hooks.preToolUse[0].command).toContain("hook cursor");
    expect(cursor.hooks.beforeShellExecution).toHaveLength(1);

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

  it("does not take the user's hook for ours because the project folder has our name in it", () => {
    const parent = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-named-"));
    const dir = path.join(parent, "supabase-guardrails-demo");
    fs.cpSync(path.join(FIXTURES, "good"), dir, { recursive: true });
    const settings = path.join(dir, ".claude", "settings.json");
    const theirs = { matcher: "Write|Edit|MultiEdit", hooks: [{ type: "command", command: `${dir}/scripts/format.sh` }] };
    fs.mkdirSync(path.dirname(settings), { recursive: true });
    fs.writeFileSync(settings, JSON.stringify({ hooks: { PostToolUse: [theirs] } }));
    fs.mkdirSync(path.join(dir, ".cursor"));
    fs.writeFileSync(path.join(dir, ".cursor", "hooks.json"), JSON.stringify({ version: 1, hooks: { preToolUse: [{ command: `${dir}/scripts/check.sh` }] } }));

    expect(cli(["init", "--claude", "--cursor"], dir).code).toBe(0);

    const post = JSON.parse(fs.readFileSync(settings, "utf8")).hooks.PostToolUse;
    expect(post[0]).toEqual(theirs);
    expect(post).toHaveLength(2);
    expect(post[1].matcher).toBe("Write|Edit|MultiEdit|Bash");
    expect(post[1].hooks[0].command).toContain("hook claude");
    const pre = JSON.parse(fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")).hooks.preToolUse;
    expect(pre).toHaveLength(2);
    expect(pre[1].command).toContain("hook cursor");
  });

  it("does not add its hooks twice with a custom --hook-command", () => {
    const dir = copyFixture("good");
    const args = ["init", "--claude", "--cursor", "--hook-command", "node ./scripts/supabase-guardrails-hook.cjs"];
    expect(cli(args, dir).code).toBe(0);
    const read = () => [fs.readFileSync(path.join(dir, ".claude", "settings.json"), "utf8"), fs.readFileSync(path.join(dir, ".cursor", "hooks.json"), "utf8")];
    const first = read();
    expect(first[0]).toContain("node ./scripts/supabase-guardrails-hook.cjs hook claude");
    expect(cli(args, dir).code).toBe(0);
    expect(read()).toEqual(first);
  });

  it("knows its own hook when the agent name is quoted or left out", () => {
    for (const command of ["npx supabase-guardrails hook 'claude'", "npx --yes supabase-guardrails@0.1.0 hook", 'node "$CLAUDE_PROJECT_DIR"/node_modules/supabase-guardrails/dist/cli.cjs hook claude']) {
      const dir = copyFixture("good");
      const settings = path.join(dir, ".claude", "settings.json");
      fs.mkdirSync(path.dirname(settings), { recursive: true });
      fs.writeFileSync(settings, JSON.stringify({ hooks: { PostToolUse: [{ matcher: "Write", hooks: [{ type: "command", command }] }] } }));
      expect(cli(["init", "--claude"], dir).code).toBe(0);
      // The user's own matcher is kept, and no second copy of the hook is added.
      expect(JSON.parse(fs.readFileSync(settings, "utf8")).hooks.PostToolUse).toEqual([{ matcher: "Write", hooks: [{ type: "command", command }] }]);
    }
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
    expect(post[1].hooks).toEqual([ours]);
  });
});

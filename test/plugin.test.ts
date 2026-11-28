import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { claudeHooksConfig, cursorHooksConfig, devinHooksConfig, devinPluginLauncher } from "../src/init";
import { FIXTURES } from "./helpers";

const ROOT = path.join(__dirname, "..");
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), "utf8");
const json = (p: string) => JSON.parse(read(p));

describe("plugin packaging", () => {
  it("Cursor manifest points at files that exist", () => {
    const m = json(".cursor-plugin/plugin.json");
    expect(m.name).toBe("supabase-guardrails");
    expect(m.version).toBe(json("package.json").version);
    for (const key of ["rules", "skills", "commands", "hooks", "logo"]) {
      expect(fs.existsSync(path.join(ROOT, m[key])), key).toBe(true);
    }
  });

  it("Claude manifest points at files that exist", () => {
    const m = json(".claude-plugin/plugin.json");
    expect(m.version).toBe(json("package.json").version);
    expect(fs.existsSync(path.join(ROOT, m.hooks))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, m.commands))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "skills/supabase-db-safety/SKILL.md"))).toBe(true);
  });

  it("Devin manifest and root hooks point at files that exist", () => {
    const m = json(".devin-plugin/plugin.json");
    expect(m.name).toBe("supabase-guardrails");
    expect(m.version).toBe(json("package.json").version);
    expect(json("hooks.json")).toEqual(devinHooksConfig(devinPluginLauncher()));
    expect(fs.existsSync(path.join(ROOT, "dist/cli.cjs"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, "skills/supabase-db-safety/SKILL.md"))).toBe(true);
  });

  it("neither tool auto-loads the other's hook file", () => {
    expect(fs.existsSync(path.join(ROOT, "hooks/hooks.json"))).toBe(false);
  });

  it("plugin hooks use the same events and matchers as `init`", () => {
    expect(json("hooks/cursor-hooks.json")).toEqual(cursorHooksConfig("node ./dist/cli.cjs"));
    const claude = json("hooks/claude-hooks.json");
    expect(claude.hooks).toEqual(claudeHooksConfig('node "${CLAUDE_PLUGIN_ROOT}/dist/cli.cjs"').hooks);
  });

  it("the plugin rule and the init template have the same text", () => {
    const mdc = read("rules/supabase-db-safety.mdc");
    const body = mdc.replace(/^---[\s\S]*?---\n\n/, "");
    expect(body).toBe(read("templates/agent-rules.md"));
    expect(mdc).toMatch(/alwaysApply: true/);
  });

  it("the skill has name and description frontmatter", () => {
    const skill = read("skills/supabase-db-safety/SKILL.md");
    expect(skill).toMatch(/^---\nname: supabase-db-safety\ndescription: .+\n---/);
  });

  it("the Cursor plugin hook command works from the plugin root", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-plugin-"));
    fs.cpSync(path.join(FIXTURES, "good"), project, { recursive: true });
    const payload = {
      hook_event_name: "preToolUse",
      cursor_version: "test",
      workspace_roots: [project],
      tool_name: "Write",
      tool_input: { file_path: path.join(project, "supabase/migrations/20240301000000_x.sql"), content: "create table public.x (id int);" },
    };
    const command = json("hooks/cursor-hooks.json").hooks.preToolUse[0].command as string;
    const r = spawnSync("sh", ["-c", command], { cwd: ROOT, input: JSON.stringify(payload), encoding: "utf8" });
    expect(JSON.parse(r.stdout).permission).toBe("deny");
  });

  it("the Devin plugin hook command works with PLUGIN_ROOT and a lowercase payload", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-plugin-"));
    fs.cpSync(path.join(FIXTURES, "good"), project, { recursive: true });
    const payload = {
      hook_event_name: "PreToolUse",
      session_id: "devin-session",
      prompt_id: "prompt",
      tool_name: "write",
      tool_input: { file_path: path.join(project, "supabase/migrations/20240301000000_x.sql"), content: "create table public.x (id int);" },
    };
    const command = json("hooks.json").PreToolUse[0].hooks[0].command as string;
    const r = spawnSync("sh", ["-c", command], {
      cwd: project,
      input: JSON.stringify(payload),
      encoding: "utf8",
      env: { ...process.env, PLUGIN_ROOT: ROOT },
    });
    expect(JSON.parse(r.stdout).decision).toBe("block");
  });

  it("the Claude plugin hook command works with CLAUDE_PLUGIN_ROOT", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-plugin-"));
    fs.cpSync(path.join(FIXTURES, "good"), project, { recursive: true });
    const payload = {
      hook_event_name: "PreToolUse",
      cwd: project,
      tool_name: "Bash",
      tool_input: { command: "supabase db reset --linked" },
    };
    const command = json("hooks/claude-hooks.json").hooks.PreToolUse[0].hooks[0].command as string;
    const r = spawnSync("sh", ["-c", command], {
      cwd: project,
      input: JSON.stringify(payload),
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PLUGIN_ROOT: ROOT },
    });
    expect(JSON.parse(r.stdout).hookSpecificOutput.permissionDecision).toBe("deny");
  });
});

import * as fs from "node:fs";
import * as path from "node:path";
import { VERSION } from "./version";
import { runDoctor } from "./doctor";

const START = "<!-- supabase-guardrails:start -->";
const END = "<!-- supabase-guardrails:end -->";

function templatesDir(): string {
  const candidates = [path.join(__dirname, "..", "templates"), path.join(__dirname, "..", "..", "templates")];
  const found = candidates.find((c) => fs.existsSync(path.join(c, "agent-rules.md")));
  if (!found) throw new Error("templates/ folder not found next to the CLI");
  return found;
}

function readJson(file: string): any {
  if (!fs.existsSync(file)) return {};
  const text = fs.readFileSync(file, "utf8").trim();
  return text ? JSON.parse(text) : {};
}

function writeJson(file: string, data: unknown): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

/**
 * How a project-level hook should launch the CLI. The default is a small launcher committed
 * with the project. It can use the vendored checker before npm install, or node_modules when
 * the project intentionally uses --no-vendor.
 */
export function hookLauncher(cwd: string, override?: string): string {
  void cwd;
  if (override) return override;
  return "node .supabase-guardrails/hook.cjs";
}

export function cursorHooksConfig(launcher: string): any {
  const command = `${launcher} hook cursor`;
  return {
    version: 1,
    hooks: {
      preToolUse: [{ command, matcher: "Write|MCP:.*(execute_sql|apply_migration)", timeout: 15 }],
      postToolUse: [{ command, matcher: "Write", timeout: 15 }],
      beforeShellExecution: [{ command, matcher: "supabase|psql|pgcli|migrations", timeout: 15 }],
    },
  };
}

export function claudeHooksConfig(launcher: string): any {
  const command = `${launcher} hook claude`;
  const entry = (matcher: string) => ({ matcher, hooks: [{ type: "command", command, timeout: 15 }] });
  return {
    hooks: {
      PreToolUse: [entry("Write|Edit|MultiEdit|Bash|mcp__.*(execute_sql|apply_migration)")],
      // Bash: a command can rewrite a migration or env file (sed -i, python); those are re-checked afterwards.
      PostToolUse: [entry("Write|Edit|MultiEdit|Bash")],
      // A command that exits non-zero fires this event instead of PostToolUse.
      PostToolUseFailure: [entry("Bash")],
    },
  };
}

function copyIfChanged(source: string, target: string): boolean {
  const next = fs.readFileSync(source);
  if (fs.existsSync(target) && fs.readFileSync(target).equals(next)) return false;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (path.resolve(source) !== path.resolve(target)) fs.copyFileSync(source, target);
  else fs.writeFileSync(target, next);
  return true;
}

function distDir(): string {
  const candidates = [__dirname, path.join(__dirname, "..", "dist")];
  const found = candidates.find((dir) => fs.existsSync(path.join(dir, "cli.cjs")) && fs.existsSync(path.join(dir, "libpg-query.wasm")));
  if (!found) throw new Error("dist/cli.cjs and dist/libpg-query.wasm were not found next to the CLI");
  return found;
}

function vendorLauncher(cwd: string, tpl: string): "created" | "updated" | "unchanged" {
  const dir = path.join(cwd, ".supabase-guardrails");
  const target = path.join(dir, "hook.cjs");
  const existed = fs.existsSync(target);
  const changed = copyIfChanged(path.join(tpl, "hook.cjs"), target);
  const versionFile = path.join(dir, "version.json");
  const versionText = `${JSON.stringify({ version: VERSION }, null, 2)}\n`;
  let versionChanged = false;
  if (!fs.existsSync(versionFile) || fs.readFileSync(versionFile, "utf8") !== versionText) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(versionFile, versionText);
    versionChanged = true;
  }
  if (!existed) return "created";
  return changed || versionChanged ? "updated" : "unchanged";
}

function vendorRuntime(cwd: string): "created" | "updated" | "unchanged" {
  const source = distDir();
  const dir = path.join(cwd, ".supabase-guardrails");
  const existed = fs.existsSync(path.join(dir, "cli.cjs")) && fs.existsSync(path.join(dir, "libpg-query.wasm"));
  let changed = false;
  for (const name of ["cli.cjs", "libpg-query.wasm"]) {
    changed = copyIfChanged(path.join(source, name), path.join(dir, name)) || changed;
  }
  if (!existed) return "created";
  return changed ? "updated" : "unchanged";
}

function removeVendoredRuntime(cwd: string): boolean {
  let removed = false;
  for (const name of ["cli.cjs", "libpg-query.wasm"]) {
    const file = path.join(cwd, ".supabase-guardrails", name);
    if (!fs.existsSync(file)) continue;
    fs.rmSync(file, { force: true });
    removed = true;
  }
  return removed;
}

function gitignoreIgnoresVendor(cwd: string): boolean {
  const file = path.join(cwd, ".gitignore");
  if (!fs.existsSync(file)) return false;
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .some((line) => /^\/?\.supabase-guardrails\/?$/.test(line));
}

function isOursCommand(command: unknown): boolean {
  return String(command ?? "").includes("supabase-guardrails");
}

function projectVendoredTarget(prefix: string, cwd: string): boolean {
  const target = /^\s*node\s+(\S+)\s*$/.exec(prefix)?.[1]?.replace(/["']/g, "");
  if (!target) return false;
  const projectChecker = path.resolve(cwd, ".supabase-guardrails", "cli.cjs");
  if (path.isAbsolute(target)) {
    if (path.resolve(target) === projectChecker) return true;
    // macOS can give the same project two prefixes, /var and /private/var.
    // The CLI itself may already have been removed by --no-vendor.
    const dir = path.dirname(target);
    return path.basename(target) === "cli.cjs" && fs.existsSync(dir) &&
      fs.realpathSync(dir) === path.dirname(projectChecker);
  }
  let rootedByProjectVar = false;
  let normalized = target.replace(/^\$\{?(?:CLAUDE_PROJECT_DIR|CURSOR_PROJECT_DIR)\}?/, () => {
    rootedByProjectVar = true;
    return "";
  });
  if (rootedByProjectVar) normalized = normalized.replace(/^\//, "");
  return normalized === ".supabase-guardrails/cli.cjs" || normalized === "./.supabase-guardrails/cli.cjs";
}

/** Replace standalone launchers written by older releases, keeping the hook arguments. Compound shell commands are user-customized and left untouched. */
function upgradeLegacyLauncher(command: string, launcher: string, cwd: string): string {
  const hookAt = command.search(/\bhook\s+(cursor|claude)\b/);
  if (hookAt < 0) return command;
  const prefix = command.slice(0, hookAt);
  const legacyNodeModules = /^\s*node\s+(?:"[^"]*node_modules\/supabase-guardrails\/dist\/cli\.cjs"|'[^']*node_modules\/supabase-guardrails\/dist\/cli\.cjs'|\S*node_modules\/supabase-guardrails\/dist\/cli\.cjs)\s*$/.test(prefix);
  const directVendored = projectVendoredTarget(prefix, cwd);
  const legacyNpx = /^\s*npx\s+(?:--?\S+\s+)*\S*supabase-guardrails\S*\s*$/.test(prefix);
  if (!legacyNodeModules && !directVendored && !legacyNpx) return command;
  return `${launcher} ${command.slice(hookAt)}`;
}

function mergeCursorHooks(file: string, launcher: string): boolean {
  const cwd = path.dirname(path.dirname(file));
  const current = readJson(file);
  const wanted = cursorHooksConfig(launcher);
  current.version ??= 1;
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries<any[]>(wanted.hooks)) {
    const list: any[] = (current.hooks[event] ??= []);
    let found = false;
    for (const h of list) {
      if (!isOursCommand(h.command)) continue;
      found = true;
      const next = upgradeLegacyLauncher(String(h.command), launcher, cwd);
      if (next !== h.command) {
        h.command = next;
        changed = true;
      }
    }
    if (found) continue;
    list.push(...entries);
    changed = true;
  }
  if (changed) writeJson(file, current);
  return changed;
}

/** Default matchers from earlier releases, by event. */
const OLD_CLAUDE_MATCHERS: Record<string, string[]> = { PostToolUse: ["Write|Edit|MultiEdit"] };

function mergeClaudeHooks(file: string, launcher: string): boolean {
  const cwd = path.dirname(path.dirname(file));
  const current = readJson(file);
  const wanted = claudeHooksConfig(launcher);
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries<any[]>(wanted.hooks)) {
    const list: any[] = (current.hooks[event] ??= []);
    const isOurs = (h: any): boolean => isOursCommand(h.command);
    const ours = list.filter((m) => (m.hooks ?? []).some(isOurs));
    if (ours.length > 0) {
      // Entries written by an older version get the new default matcher; edited matchers are kept.
      for (const m of ours) {
        for (const h of m.hooks ?? []) {
          if (!isOurs(h)) continue;
          const next = upgradeLegacyLauncher(String(h.command), launcher, cwd);
          if (next !== h.command) {
            h.command = next;
            changed = true;
          }
        }
        if (!OLD_CLAUDE_MATCHERS[event]?.includes(m.matcher)) continue;
        if (m.hooks.every(isOurs)) {
          m.matcher = entries[0].matcher;
        } else {
          // The group also holds the user's own hooks, which must keep running for edits only.
          // Our hook moves to its own group with the new matcher.
          list.push({ ...entries[0], hooks: m.hooks.filter(isOurs) });
          m.hooks = m.hooks.filter((h: any) => !isOurs(h));
        }
        changed = true;
      }
      continue;
    }
    list.push(...entries);
    changed = true;
  }
  if (changed) writeJson(file, current);
  return changed;
}

function upsertBlock(file: string, block: string): "created" | "updated" | "unchanged" {
  const wrapped = `${START}\n${block.trim()}\n${END}\n`;
  if (!fs.existsSync(file)) {
    fs.writeFileSync(file, wrapped);
    return "created";
  }
  const text = fs.readFileSync(file, "utf8");
  const s = text.indexOf(START);
  const e = text.indexOf(END);
  const next = s >= 0 && e > s ? text.slice(0, s) + wrapped.trimEnd() + text.slice(e + END.length) : `${text.trimEnd()}\n\n${wrapped}`;
  if (next === text) return "unchanged";
  fs.writeFileSync(file, next);
  return "updated";
}

export function runInit(cwd: string, flags: Record<string, string | boolean>): number {
  const chosen = ["cursor", "claude", "codex", "rules", "ci"].filter((k) => flags[k]);
  const all = chosen.length === 0;
  const want = (k: string): boolean => (all && k !== "codex") || chosen.includes(k);
  const customLauncher = typeof flags["hook-command"] === "string" ? flags["hook-command"] : undefined;
  const vendor = flags["no-vendor"] !== true && !customLauncher;
  const launcher = hookLauncher(cwd, customLauncher);
  const tpl = templatesDir();
  const rules = fs.readFileSync(path.join(tpl, "agent-rules.md"), "utf8");
  const done: string[] = [];
  const hookCommands: string[] = [];

  if (!customLauncher && (want("cursor") || want("claude") || want("codex"))) {
    const launcherState = vendorLauncher(cwd, tpl);
    if (launcherState !== "unchanged") done.push(`.supabase-guardrails/hook.cjs and version.json (${launcherState})`);
    if (vendor) {
      const state = vendorRuntime(cwd);
      if (state !== "unchanged") done.push(`.supabase-guardrails/cli.cjs and libpg-query.wasm (${state})`);
    } else if (flags["no-vendor"] === true && removeVendoredRuntime(cwd)) {
      done.push(".supabase-guardrails/cli.cjs and libpg-query.wasm (removed for --no-vendor)");
    }
  }

  if (want("cursor")) {
    hookCommands.push(`${launcher} hook cursor`);
    if (mergeCursorHooks(path.join(cwd, ".cursor", "hooks.json"), launcher)) done.push(".cursor/hooks.json (agent hooks)");
    const mdc = path.join(cwd, ".cursor", "rules", "supabase-db-safety.mdc");
    if (!fs.existsSync(mdc)) {
      fs.mkdirSync(path.dirname(mdc), { recursive: true });
      fs.writeFileSync(mdc, `---
description: Database safety rules for Supabase/Postgres (RLS, migrations, secrets)
alwaysApply: true
---

${rules}`);
      done.push(".cursor/rules/supabase-db-safety.mdc (agent rules)");
    }
  }
  if (want("codex")) {
    const file = path.join(cwd, ".codex", "hooks.json");
    const current = readJson(file);
    current.hooks ??= {};
    const groups: any[] = (current.hooks.PreToolUse ??= []);
    // Codex starts the hook in the session directory, which can be below the Git root.
    const codexLauncher = customLauncher ?? 'node "$(git rev-parse --show-toplevel 2>/dev/null || pwd)"/.supabase-guardrails/hook.cjs';
    const command = `${codexLauncher} hook codex`;
    hookCommands.push(command);
    if (!groups.some(group => group.hooks?.some((h: any) => h.command === command))) {
      groups.push({
        matcher: "^(Bash|apply_patch|mcp__.+__(execute_sql|apply_migration))$",
        hooks: [{ type: "command", command, timeout: 5 }],
      });
      writeJson(file, current);
      done.push(".codex/hooks.json (agent hooks)");
    }
  }
  if (want("claude")) {
    // Claude Code may run hooks from a subdirectory; CLAUDE_PROJECT_DIR is set by Claude Code and by Cursor.
    const claudeLauncher = launcher.startsWith("node .supabase-guardrails/")
      ? launcher.replace("node .supabase-guardrails/", 'node "$CLAUDE_PROJECT_DIR"/.supabase-guardrails/')
      : launcher.startsWith("node node_modules/")
        ? launcher.replace("node node_modules/", 'node "$CLAUDE_PROJECT_DIR"/node_modules/')
        : launcher;
    hookCommands.push(`${claudeLauncher} hook claude`);
    if (mergeClaudeHooks(path.join(cwd, ".claude", "settings.json"), claudeLauncher)) done.push(".claude/settings.json (agent hooks)");
  }
  if (want("rules")) {
    for (const name of ["AGENTS.md", "CLAUDE.md"]) {
      const r = upsertBlock(path.join(cwd, name), rules);
      if (r !== "unchanged") done.push(`${name} (database safety rules, ${r})`);
    }
  }
  if (want("ci")) {
    const wf = path.join(cwd, ".github", "workflows", "supabase-guardrails.yml");
    if (!fs.existsSync(wf)) {
      fs.mkdirSync(path.dirname(wf), { recursive: true });
      fs.copyFileSync(path.join(tpl, "github-workflow.yml"), wf);
      done.push(".github/workflows/supabase-guardrails.yml (CI)");
    }
  }

  if (done.length === 0) console.log("Everything is already set up. Nothing changed.");
  else {
    console.log("supabase-guardrails is set up:");
    for (const d of done) console.log(`  + ${d}`);
  }
  for (const command of hookCommands) console.log(`Hooks run: ${command}`);
  if (vendor && hookCommands.length) {
    console.log("Commit .supabase-guardrails/ so hooks work in a fresh clone. Cursor Cloud Agents can run the vendored checker. Codex cloud cannot run local command hooks.");
  } else if (hookCommands.length && !customLauncher) {
    console.log("Using --no-vendor: hooks need npm install before agents start. Cloud agents often do not run it.");
  }
  if (launcher.includes("npx") || launcher.includes("node_modules/")) {
    console.log("Warning: this hook command needs a published npm package or node_modules. It will not work in a clone until install has run.");
  }
  if (gitignoreIgnoresVendor(cwd)) {
    console.log("Warning: .gitignore ignores .supabase-guardrails/. Remove that rule or add a negation, then commit the hook files.");
  }
  console.log("Next: npx supabase-guardrails check    (existing project with many findings? run `baseline` first)");
  console.log("\nChecking the setup:");
  runDoctor(cwd, { untrackedAsNext: true });
  return 0;
}

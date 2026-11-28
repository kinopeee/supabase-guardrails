import * as fs from "node:fs";
import * as path from "node:path";
import { VERSION } from "./version";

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

/** How a project-level hook should launch the CLI. A local install is fastest; npx works everywhere. */
export function hookLauncher(cwd: string, override?: string): string {
  if (override) return override;
  const local = path.join(cwd, "node_modules", "supabase-guardrails", "dist", "cli.cjs");
  if (fs.existsSync(local)) return "node node_modules/supabase-guardrails/dist/cli.cjs";
  const version = VERSION.includes("dev") ? "latest" : VERSION;
  return `npx --yes supabase-guardrails@${version}`;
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

/**
 * Whether a hook entry runs this tool. Two things must hold:
 * - the package name stands on its own in the command (`supabase-guardrails@0.1.0`,
 *   `node_modules/supabase-guardrails/dist/cli.cjs`), not as part of a longer name such as the
 *   project folder `supabase-guardrails-demo`;
 * - `hook` is an argument. The agent name after it is optional and may be quoted, so it is not required.
 *
 * A hook whose command is exactly the one `init` is about to write is ours too. That covers a
 * custom `--hook-command`, which can be anything.
 */
function isOurHook(h: any, wanted?: string): boolean {
  const command = String(h?.command ?? "");
  if (wanted !== undefined && command === wanted) return true;
  return /(?:^|[\s/"'=])supabase-guardrails(?=$|[\s/"'@])/.test(command) && /(?:^|\s)["']?hook["']?(?=\s|$)/.test(command);
}

function mergeCursorHooks(file: string, launcher: string): boolean {
  const current = readJson(file);
  const wanted = cursorHooksConfig(launcher);
  current.version ??= 1;
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries<any[]>(wanted.hooks)) {
    const list: any[] = (current.hooks[event] ??= []);
    if (list.some((h) => isOurHook(h, entries[0]?.command))) continue;
    list.push(...entries);
    changed = true;
  }
  if (changed) writeJson(file, current);
  return changed;
}

/** Default matchers from earlier releases, by event. */
const OLD_CLAUDE_MATCHERS: Record<string, string[]> = { PostToolUse: ["Write|Edit|MultiEdit"] };

function mergeClaudeHooks(file: string, launcher: string): boolean {
  const current = readJson(file);
  const wanted = claudeHooksConfig(launcher);
  current.hooks ??= {};
  let changed = false;
  for (const [event, entries] of Object.entries<any[]>(wanted.hooks)) {
    const list: any[] = (current.hooks[event] ??= []);
    const isOurs = (h: any): boolean => isOurHook(h, entries[0]?.hooks?.[0]?.command);
    const ours = list.filter((m) => (m.hooks ?? []).some(isOurs));
    if (ours.length > 0) {
      // Entries written by an older version get the new default matcher; edited matchers are kept.
      for (const m of ours) {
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
  const chosen = ["cursor", "claude", "rules", "ci"].filter((k) => flags[k]);
  const all = chosen.length === 0;
  const want = (k: string): boolean => all || chosen.includes(k);
  const launcher = hookLauncher(cwd, typeof flags["hook-command"] === "string" ? flags["hook-command"] : undefined);
  const tpl = templatesDir();
  const rules = fs.readFileSync(path.join(tpl, "agent-rules.md"), "utf8");
  const done: string[] = [];

  if (want("cursor")) {
    if (mergeCursorHooks(path.join(cwd, ".cursor", "hooks.json"), launcher)) done.push(".cursor/hooks.json (agent hooks)");
    const mdc = path.join(cwd, ".cursor", "rules", "supabase-db-safety.mdc");
    if (!fs.existsSync(mdc)) {
      fs.mkdirSync(path.dirname(mdc), { recursive: true });
      fs.writeFileSync(mdc, `---\ndescription: Database safety rules for Supabase/Postgres (RLS, migrations, secrets)\nalwaysApply: true\n---\n\n${rules}`);
      done.push(".cursor/rules/supabase-db-safety.mdc (agent rules)");
    }
  }
  if (want("claude")) {
    // Claude Code may run hooks from a subdirectory; CLAUDE_PROJECT_DIR is set by Claude Code and by Cursor.
    const claudeLauncher = launcher.startsWith("node node_modules/") ? launcher.replace("node node_modules/", 'node "$CLAUDE_PROJECT_DIR"/node_modules/') : launcher;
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
  console.log(`\nHooks run: ${launcher} hook ...`);
  if (launcher.startsWith("npx")) {
    console.log("Tip: `npm i -D supabase-guardrails` and run init again to make hooks start faster (no npx lookup).");
  }
  console.log("Next: npx supabase-guardrails check    (existing project with many findings? run `baseline` first)");
  return 0;
}

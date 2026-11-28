import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { activeFindings, runCheck } from "./check";
import { isIgnoredPath, loadConfig, type Config } from "./config";
import { findSupabaseRoot, migrationFiles, toPosix } from "./project";
import { formatAgentMessage, formatUserMessage } from "./report";
import { isCodeFile, isEnvFile } from "./secrets/scan";
import { analyzeCommand, analyzeSqlText, decide, effectiveCwd, type Decision } from "./shell";
import { SEVERITY_RANK, type Finding } from "./types";

export type Dialect = "cursor" | "claude";

type Action =
  | { kind: "write"; filePath: string; content: string }
  | { kind: "postwrite"; filePath: string }
  | { kind: "shell"; command: string; cwd?: string }
  | { kind: "postshell" }
  | { kind: "sql"; tool: string; sql: string; migrationName?: string }
  | { kind: "none" };

interface HookOutcome {
  phase: "pre" | "post";
  decision: Decision;
  findings: Finding[];
  target: string;
  what: "write" | "edit" | "command" | "SQL";
  /** Findings span several files, so the message names the file of each one. */
  showFile?: boolean;
}

export interface HookResult {
  stdout: string;
  exitCode: number;
  /** For logs and tests. */
  decision: Decision | "context" | "none" | "error";
}

const CURSOR_PRE_EVENTS = new Set(["preToolUse", "beforeShellExecution", "beforeMCPExecution"]);

export function detectDialect(payload: any, hint?: string): Dialect {
  if (payload?.cursor_version || /^(preToolUse|postToolUse|beforeShellExecution|beforeMCPExecution|afterFileEdit)$/.test(payload?.hook_event_name ?? "")) {
    return "cursor";
  }
  if (/^(PreToolUse|PostToolUse|PostToolUseFailure)$/.test(payload?.hook_event_name ?? "")) return "claude";
  return hint === "cursor" ? "cursor" : "claude";
}

function parseMaybeJson(v: unknown): any {
  if (typeof v !== "string") return v ?? {};
  try {
    return JSON.parse(v);
  } catch {
    return {};
  }
}

function applyEdits(current: string, edits: Array<{ old_string: string; new_string: string; replace_all?: boolean }>): string | undefined {
  let text = current;
  for (const e of edits) {
    if (typeof e.old_string !== "string" || typeof e.new_string !== "string") return undefined;
    if (e.old_string === "") {
      text = e.new_string + text;
      continue;
    }
    if (!text.includes(e.old_string)) return undefined;
    text = e.replace_all ? text.split(e.old_string).join(e.new_string) : text.replace(e.old_string, () => e.new_string);
  }
  return text;
}

function sqlToolName(name: string): "execute_sql" | "apply_migration" | undefined {
  const m = name.match(/(execute_sql|apply_migration)$/);
  return m ? (m[1] as "execute_sql" | "apply_migration") : undefined;
}

function normalize(payload: any, dialect: Dialect, root: string): Action {
  const event: string = payload.hook_event_name ?? "";
  const tool: string = payload.tool_name ?? "";
  const input = parseMaybeJson(payload.tool_input);
  // A Bash command that exits non-zero fires PostToolUseFailure instead of PostToolUse; it may still have changed files.
  const isPost = /^(postToolUse|PostToolUse|PostToolUseFailure)$/.test(event);

  if (event === "beforeShellExecution") return { kind: "shell", command: payload.command ?? "", cwd: payload.cwd || undefined };
  if (event === "beforeMCPExecution") {
    const t = sqlToolName(tool);
    return t && typeof input.query === "string" ? { kind: "sql", tool: t, sql: input.query, migrationName: input.name } : { kind: "none" };
  }
  if (event === "afterFileEdit") return { kind: "none" };

  const filePath: string | undefined = input.file_path ?? input.path ?? input.target_file;
  if (/^(Write|Edit|MultiEdit|StrReplace)$/.test(tool) && filePath) {
    if (isPost) return { kind: "postwrite", filePath };
    if (typeof input.content === "string") return { kind: "write", filePath, content: input.content };
    const abs = path.resolve(root, filePath);
    let current = "";
    try {
      current = fs.readFileSync(abs, "utf8");
    } catch {
      current = "";
    }
    const edits = Array.isArray(input.edits) ? input.edits : [input];
    const next = applyEdits(current, edits);
    return next === undefined ? { kind: "none" } : { kind: "write", filePath, content: next };
  }
  if (tool === "Bash" || tool === "Shell") {
    if (isPost) return { kind: "postshell" };
    if (typeof input.command === "string") {
      return { kind: "shell", command: input.command, cwd: input.cwd || input.working_directory || undefined };
    }
  }
  const t = sqlToolName(tool);
  if (t && !isPost && typeof input.query === "string") return { kind: "sql", tool: t, sql: input.query, migrationName: input.name };
  void dialect;
  return { kind: "none" };
}

function projectRoot(payload: any, filePath?: string): string {
  const roots: string[] = Array.isArray(payload.workspace_roots) ? payload.workspace_roots : [];
  if (filePath && path.isAbsolute(filePath)) {
    const match = roots.filter((r) => filePath.startsWith(r.endsWith(path.sep) ? r : r + path.sep)).sort((a, b) => b.length - a.length)[0];
    if (match) return match;
  }
  return roots[0] || process.env.CURSOR_PROJECT_DIR || process.env.CLAUDE_PROJECT_DIR || payload.cwd || process.cwd();
}

function isCheckable(file: string): boolean {
  return file.endsWith(".sql") || isEnvFile(file) || isCodeFile(file);
}

async function checkFile(abs: string, root: string, content: string | undefined): Promise<Finding[]> {
  const config = loadConfig(path.dirname(abs), root);
  if (isIgnoredPath(abs, config)) return [];
  const overrides = content === undefined ? undefined : new Map([[abs, content]]);
  const sqlFiles: string[] = [];
  const otherFiles: string[] = [];
  if (abs.endsWith(".sql")) {
    if (/\/supabase\/migrations\/[^/]+\.sql$/.test(toPosix(abs))) {
      const sbRoot = findSupabaseRoot(path.dirname(abs), root);
      if (sbRoot) sqlFiles.push(...migrationFiles(sbRoot));
    }
    if (!overrides) sqlFiles.push(abs);
  } else if (!overrides) {
    otherFiles.push(abs);
  }
  const res = await runCheck({ cwd: root, sqlFiles, otherFiles, config, overrides, onlyFiles: new Set([abs]) });
  return activeFindings(res.findings);
}

/** Findings in several files at once; files in one folder share a config and a migration history. */
async function checkChangedFiles(files: string[], root: string): Promise<Finding[]> {
  const byDir = new Map<string, string[]>();
  for (const f of files) byDir.set(path.dirname(f), [...(byDir.get(path.dirname(f)) ?? []), f]);
  const out: Finding[] = [];
  for (const [dir, group] of byDir) {
    const config = loadConfig(dir, root);
    const wanted = group.filter((f) => !isIgnoredPath(f, config));
    if (wanted.length === 0) continue;
    const sql = wanted.filter((f) => f.endsWith(".sql"));
    const sbRoot = sql.length > 0 ? findSupabaseRoot(dir, root) : undefined;
    const sqlFiles = [...new Set([...(sbRoot ? migrationFiles(sbRoot) : []), ...sql])];
    const otherFiles = wanted.filter((f) => !f.endsWith(".sql"));
    const res = await runCheck({ cwd: root, sqlFiles, otherFiles, config, onlyFiles: new Set(wanted) });
    out.push(...activeFindings(res.findings));
  }
  return out;
}

function stateDir(): string {
  return process.env.SUPABASE_GUARDRAILS_STATE_DIR || path.join(os.tmpdir(), "supabase-guardrails-hooks");
}

/**
 * A shell command can rewrite a migration or an env file with any tool (sed -i, python, git checkout),
 * and the command text does not say what the result will be. So we note mtime and size before the
 * command and re-check the files that differ afterwards.
 */
interface ShellSnapshot {
  root: string;
  /** Folders whose `.env*` files and `supabase/migrations/*.sql` are watched. */
  dirs: string[];
  files: Record<string, [mtimeMs: number, size: number]>;
}

function watchedFiles(dirs: string[]): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  for (const dir of dirs) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      // The folder may be gone after the command.
    }
    const files = [...names.filter((n) => isEnvFile(n)).map((n) => path.join(dir, n)), ...migrationFiles(dir)];
    for (const f of files) {
      try {
        const st = fs.statSync(f);
        if (st.isFile()) out[f] = [st.mtimeMs, st.size];
      } catch {
        // Deleted in between: nothing to check.
      }
    }
  }
  return out;
}

function snapshotPath(toolUseId: string): string {
  return path.join(stateDir(), createHash("sha1").update(`${toolUseId}:snapshot`).digest("hex"));
}

function saveShellSnapshot(payload: any, root: string, cwd: string, command: string): void {
  if (!payload.tool_use_id) return;
  try {
    const dirs = new Set<string>([path.resolve(root)]);
    for (const start of [root, payload.cwd, cwd, effectiveCwd(command.replace(/\\\n/g, " "), cwd)]) {
      if (typeof start !== "string" || !path.isAbsolute(start)) continue;
      const sb = findSupabaseRoot(start, root);
      if (sb) dirs.add(sb);
    }
    const snapshot: ShellSnapshot = { root, dirs: [...dirs], files: watchedFiles([...dirs]) };
    fs.mkdirSync(stateDir(), { recursive: true });
    fs.writeFileSync(snapshotPath(payload.tool_use_id), JSON.stringify(snapshot));
  } catch {
    // Without a snapshot the post-command check is skipped; the command itself is not affected.
  }
}

function takeShellSnapshot(payload: any): ShellSnapshot | undefined {
  if (!payload.tool_use_id) return undefined;
  const file = snapshotPath(payload.tool_use_id);
  try {
    const snapshot = JSON.parse(fs.readFileSync(file, "utf8")) as ShellSnapshot;
    fs.rmSync(file, { force: true });
    return snapshot;
  } catch {
    return undefined;
  }
}

async function evaluate(action: Action, root: string, payload: any): Promise<HookOutcome | undefined> {
  switch (action.kind) {
    case "write": {
      const abs = path.resolve(root, action.filePath);
      if (!isCheckable(abs)) return undefined;
      const config = loadConfig(path.dirname(abs), root);
      const findings = await checkFile(abs, root, action.content);
      const blocking = findings.filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn] || f.ignoreProblem);
      return { phase: "pre", decision: blocking.length ? "deny" : "allow", findings: blocking, target: toPosix(path.relative(root, abs)), what: payload.tool_name === "Write" ? "write" : "edit" };
    }
    case "postwrite": {
      const abs = path.resolve(root, action.filePath);
      if (!isCheckable(abs) || !fs.existsSync(abs)) return undefined;
      const findings = (await checkFile(abs, root, undefined)).filter((f) => f.severity !== "low");
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: toPosix(path.relative(root, abs)), what: "write" };
    }
    case "shell": {
      const cwd = action.cwd && path.isAbsolute(action.cwd) ? action.cwd : root;
      const config = loadConfig(cwd, root);
      const verdict = await analyzeCommand(action.command, cwd, config);
      if (verdict.decision !== "deny") saveShellSnapshot(payload, root, cwd, action.command);
      return { phase: "pre", decision: verdict.decision, findings: activeFindings(verdict.findings), target: action.command.slice(0, 120), what: "command" };
    }
    case "postshell": {
      const before = takeShellSnapshot(payload);
      if (!before) return undefined;
      const after = watchedFiles(before.dirs);
      const changed = Object.keys(after).filter((f) => {
        const was = before.files[f];
        return !was || was[0] !== after[f][0] || was[1] !== after[f][1];
      });
      if (changed.length === 0) return undefined;
      const findings = (await checkChangedFiles(changed, before.root)).filter((f) => f.severity !== "low");
      const files = [...new Set(findings.map((f) => f.file))];
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: `${files.join(", ")} (changed by the shell command)`, what: "write", showFile: true };
    }
    case "sql": {
      const config = loadConfig(root);
      const label = action.tool === "apply_migration" ? `(MCP apply_migration${action.migrationName ? `: ${action.migrationName}` : ""})` : "(MCP execute_sql)";
      const sbRoot = findSupabaseRoot(root, root);
      const findings =
        action.tool === "apply_migration" && sbRoot
          ? await analyzeSqlText(action.sql, root, config, { kind: "migration", label, supabaseRoot: sbRoot })
          : await analyzeSqlText(action.sql, root, config, { kind: "adhoc", label });
      const active = activeFindings(findings);
      const decision = decide(active, config.failOn);
      return { phase: "pre", decision: decision === "ask" ? "allow" : decision, findings: active.filter((f) => f.severity !== "low"), target: label, what: "SQL" };
    }
    default:
      return undefined;
  }
}

/** Two configs (e.g. .cursor/hooks.json and .claude/settings.json) can run us for the same tool call. */
const DEDUPE_WINDOW_MS = 120_000;

function claimOnce(payload: any, phase: string): boolean {
  const id = payload.tool_use_id;
  if (!id) return true;
  const dir = stateDir();
  const lock = path.join(dir, createHash("sha1").update(`${id}:${phase}`).digest("hex"));
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (Math.random() < 0.05) {
      const cutoff = Date.now() - 3600_000;
      for (const f of fs.readdirSync(dir)) {
        const p = path.join(dir, f);
        if (fs.statSync(p).mtimeMs < cutoff) fs.rmSync(p, { force: true });
      }
    }
    fs.writeFileSync(lock, "", { flag: "wx" });
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") return true;
    // Duplicate configs fire within milliseconds; an old lock means a reused id.
    try {
      if (Date.now() - fs.statSync(lock).mtimeMs > DEDUPE_WINDOW_MS) {
        fs.writeFileSync(lock, "");
        return true;
      }
    } catch {
      return true;
    }
    return false;
  }
}

function render(dialect: Dialect, event: string, outcome: HookOutcome | undefined): HookResult {
  const isPreEvent = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
  if (!outcome || outcome.decision === "allow" || outcome.findings.length === 0) {
    if (dialect === "cursor") return { stdout: isPreEvent ? JSON.stringify({ permission: "allow" }) : "{}", exitCode: 0, decision: "allow" };
    return { stdout: "", exitCode: 0, decision: "allow" };
  }

  if (outcome.phase === "post") {
    const hasHigh = outcome.findings.some((f) => f.severity === "high");
    const msg = formatAgentMessage(outcome.findings, { action: "warning", target: outcome.target, what: "write", showFile: outcome.showFile });
    if (dialect === "cursor") return { stdout: JSON.stringify({ additional_context: msg }), exitCode: 0, decision: "context" };
    const hookEventName = event === "PostToolUseFailure" ? event : "PostToolUse";
    const out: any = { hookSpecificOutput: { hookEventName, additionalContext: msg } };
    if (hasHigh) Object.assign(out, { decision: "block", reason: msg });
    return { stdout: JSON.stringify(out), exitCode: 0, decision: "context" };
  }

  const action = outcome.decision === "deny" ? "blocked" : "warning";
  const agentMessage = formatAgentMessage(outcome.findings, { action, target: outcome.target, what: outcome.what });
  const userMessage = formatUserMessage(outcome.findings, action);

  if (dialect === "cursor") {
    // preToolUse does not enforce "ask"; only beforeShellExecution/beforeMCPExecution do.
    const permission = outcome.decision === "ask" && event === "preToolUse" ? "allow" : outcome.decision;
    // Some Cursor clients (cloud agents, verified Nov 2026) hand the agent user_message instead of
    // agent_message, so both carry the full fix; otherwise the agent cannot self-correct.
    return {
      stdout: JSON.stringify({ permission, user_message: agentMessage, agent_message: agentMessage }),
      exitCode: 0,
      decision: permission,
    };
  }
  return {
    stdout: JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: outcome.decision,
        permissionDecisionReason: outcome.decision === "deny" ? agentMessage : userMessage,
      },
    }),
    exitCode: 0,
    decision: outcome.decision,
  };
}

function failOpen(dialect: Dialect, event: string, err: unknown): HookResult {
  const message = `supabase-guardrails hook error (the action was allowed): ${(err as Error)?.message ?? String(err)}`;
  process.stderr.write(`${message}\n`);
  if (dialect === "cursor") {
    // With an unreadable payload the event is unknown; "allow" is harmless for post events.
    const pre = !event || CURSOR_PRE_EVENTS.has(event);
    return { stdout: pre ? JSON.stringify({ permission: "allow" }) : "{}", exitCode: 0, decision: "error" };
  }
  return { stdout: JSON.stringify({ systemMessage: message }), exitCode: 0, decision: "error" };
}

function log(file: string | undefined, entry: Record<string, unknown>): void {
  if (!file) return;
  try {
    fs.appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
  } catch {
    // Logging must never affect the agent.
  }
}

export async function runHook(stdin: string, opts: { hint?: string; logFile?: string } = {}): Promise<HookResult> {
  const started = performance.now();
  let payload: any = {};
  let dialect: Dialect = opts.hint === "cursor" ? "cursor" : "claude";
  let event = "";
  try {
    payload = stdin.trim() ? JSON.parse(stdin) : {};
    dialect = detectDialect(payload, opts.hint);
    event = payload.hook_event_name ?? "";
    const pre = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
    const filePath = parseMaybeJson(payload.tool_input)?.file_path;
    const root = projectRoot(payload, typeof filePath === "string" ? filePath : undefined);
    const action = normalize(payload, dialect, root);
    // beforeShellExecution shares tool_use_id with preToolUse but is the only Cursor event that
    // enforces "ask", so it is deduplicated separately.
    const phase = event === "beforeShellExecution" ? "shell" : pre ? "pre" : "post";
    if (action.kind === "none" || !claimOnce(payload, phase)) {
      return render(dialect, event, undefined);
    }
    const outcome = await evaluate(action, root, payload);
    const result = render(dialect, event, outcome);
    log(opts.logFile, {
      dialect,
      event,
      tool: payload.tool_name ?? (event === "beforeShellExecution" ? "Shell" : undefined),
      target: outcome?.target,
      decision: result.decision,
      rules: outcome?.findings.map((f) => `${f.severity}:${f.ruleId}`) ?? [],
      ms: Math.round(performance.now() - started),
    });
    return result;
  } catch (err) {
    log(opts.logFile, { dialect, event, decision: "error", error: String(err), ms: Math.round(performance.now() - started) });
    return failOpen(dialect, event, err);
  }
}

export type { Config };

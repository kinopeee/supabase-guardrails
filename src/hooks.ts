import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { codexRoot, inProject, patchFiles, shellPatches, type Patch } from "./codex";
import { activeFindings, runCheck } from "./check";
import { isIgnoredPath, loadConfig, type Config } from "./config";
import { discoverFiles, findSupabaseRoot, migrationFiles, nestedSupabaseRoots, toPosix } from "./project";
import { formatAgentMessage, formatUserMessage } from "./report";
import { isCodeFile, isEnvFile } from "./secrets/scan";
import { analyzeCommand, analyzeSqlText, decide, effectiveCwd, migrationDeletion, possibleDirs, type Decision } from "./shell";
import { SEVERITY_RANK, type Finding } from "./types";

export type Dialect = "cursor" | "claude" | "codex";

type Action =
  | { kind: "patch"; patch: Patch }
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
  /** Extra context, including advice that accompanies a blocked patch. */
  notice?: string;
}

export interface HookResult {
  stdout: string;
  exitCode: number;
  /** For logs and tests. */
  decision: Decision | "context" | "none" | "error";
}

const CURSOR_PRE_EVENTS = new Set(["preToolUse", "beforeShellExecution", "beforeMCPExecution"]);

export function detectDialect(payload: any, hint?: string): Dialect {
  if (hint === "codex") return "codex";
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
  if (dialect === "codex") {
    if (event !== "PreToolUse") return { kind: "none" };
    if (tool === "apply_patch") return { kind: "patch", patch: patchFiles(input.command, path.resolve(payload.cwd || process.cwd()), root) };
    if (tool !== "Bash" && !/^mcp__.+__(execute_sql|apply_migration)$/.test(tool)) return { kind: "none" };
  }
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

/**
 * Checks the watched files as whole folders: files in one folder share a config, and migrations are
 * replayed together. Findings are reported for every file given, not only the edited one, because an
 * edit to one migration can open a table that an earlier migration created.
 */
/** The config for a folder. Outside the project root the walk up never meets the project's config, so use it directly. */
function configFor(dir: string, root: string): Config {
  const rel = path.relative(root, dir);
  const inside = rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  return inside ? loadConfig(dir, root) : loadConfig(root, root);
}

async function checkWatchedFiles(files: string[], root: string): Promise<Finding[]> {
  const byDir = new Map<string, string[]>();
  for (const f of files) byDir.set(path.dirname(f), [...(byDir.get(path.dirname(f)) ?? []), f]);
  const out: Finding[] = [];
  for (const [dir, group] of byDir) {
    const config = configFor(dir, root);
    const wanted = group.filter((f) => !isIgnoredPath(f, config));
    if (wanted.length === 0) continue;
    const sqlFiles = wanted.filter((f) => f.endsWith(".sql"));
    const otherFiles = wanted.filter((f) => !f.endsWith(".sql"));
    const res = await runCheck({ cwd: root, sqlFiles, otherFiles, config, onlyFiles: new Set(wanted) });
    out.push(...activeFindings(res.findings));
  }
  return out;
}

/** Private to the user: on a shared /tmp another account could otherwise own the folder or read the file lists. */
function stateDir(): string {
  if (process.env.SUPABASE_GUARDRAILS_STATE_DIR) return process.env.SUPABASE_GUARDRAILS_STATE_DIR;
  const uid = typeof process.getuid === "function" ? `-${process.getuid()}` : "";
  return path.join(os.tmpdir(), `supabase-guardrails-hooks${uid}`);
}

function ensureStateDir(): string {
  const dir = stateDir();
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  // mkdir leaves an existing folder as it is, so a folder someone else made first must not be trusted.
  if (!process.env.SUPABASE_GUARDRAILS_STATE_DIR && typeof process.getuid === "function") {
    const st = fs.lstatSync(dir);
    if (!st.isDirectory() || st.uid !== process.getuid()) throw new Error(`${dir} is not owned by the current user`);
    if (st.mode & 0o077) fs.chmodSync(dir, 0o700);
  }
  return dir;
}

/**
 * A shell command can rewrite a migration or an env file with any tool (sed -i, python, git checkout),
 * and the command text does not say what the result will be. So before the command we note mtime,
 * size and a content hash of the watched files and the findings that already exist, and afterwards
 * we re-check the folders where something differs and report only findings that are new.
 */
type FileState = [mtimeMs: number, size: number, sha1: string];
/** A finding by fingerprint, and by rule and message so it is still recognized after its file is renamed. */
/** `dir` is the folder of the finding's file: an old finding can only stand in for a renamed one if its folder was re-checked. */
type KnownFinding = [fingerprint: string, key: string, severity: Finding["severity"], dir: string];
const MAX_HASHED_BYTES = 512 * 1024;

function findingKey(f: Finding): string {
  return `${f.ruleId}\0${f.message}`;
}

interface ShellSnapshot {
  root: string;
  /** Folders whose `.env*` files and `supabase/migrations/*.sql` are watched. */
  dirs: string[];
  files: Record<string, FileState>;
  /** The findings that were there before the command. */
  known: KnownFinding[];
}

function watchedFiles(dirs: string[], migrationsOnly = false): Record<string, FileState> {
  const out: Record<string, FileState> = {};
  for (const dir of dirs) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      // The folder may be gone after the command.
    }
    const envs = migrationsOnly ? [] : names.filter((n) => isEnvFile(n)).map((n) => path.join(dir, n));
    const files = [...envs, ...migrationFiles(dir)];
    for (const f of files) {
      try {
        const st = fs.statSync(f);
        if (!st.isFile()) continue;
        // The hash catches rewrites that keep mtime and size (cp -p, touch -r).
        const sha1 = st.size <= MAX_HASHED_BYTES ? createHash("sha1").update(fs.readFileSync(f)).digest("hex") : "";
        out[f] = [st.mtimeMs, st.size, sha1];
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

async function saveShellSnapshot(payload: any, root: string, cwd: string, command: string): Promise<void> {
  if (!payload.tool_use_id) return;
  try {
    // Every folder the command works in is watched, even when it has no supabase/ folder yet:
    // the command may create the first migration there. Supabase folders anywhere under the root
    // are watched too, because a command can name a file by path without entering its folder.
    const dirs = new Set<string>([path.resolve(root), ...nestedSupabaseRoots(root)]);
    for (const start of [cwd, ...possibleDirs(command.replace(/\\\n/g, " "), cwd)]) {
      dirs.add(start);
      const sb = findSupabaseRoot(start, root);
      if (sb) dirs.add(sb);
    }
    const files = watchedFiles([...dirs]);
    const known = (await checkWatchedFiles(Object.keys(files), root)).map((f): KnownFinding => [f.fingerprint, findingKey(f), f.severity, path.dirname(path.resolve(root, f.file))]);
    const snapshot: ShellSnapshot = { root, dirs: [...dirs], files, known };
    ensureStateDir();
    fs.writeFileSync(snapshotPath(payload.tool_use_id), JSON.stringify(snapshot), { mode: 0o600 });
  } catch (err) {
    // Without a snapshot the post-command check is skipped; the command itself is not affected.
    process.stderr.write(`supabase-guardrails: could not record files before the command: ${(err as Error)?.message ?? String(err)}\n`);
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

function noticePath(sessionKey: string, root: string): string {
  return path.join(stateDir(), `notice-${createHash("sha1").update(`${sessionKey}:${root}:dynamic-sql-notice`).digest("hex")}`);
}

function claimNotice(sessionKey: string, root: string): boolean {
  try {
    ensureStateDir();
    fs.writeFileSync(noticePath(sessionKey, root), "", { flag: "wx", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Opt-in experiment hook: after one SQL write succeeds, look for dynamic SQL injection findings
 * elsewhere in the project and mention them once. The scan only runs when enabled, so the default
 * hook path and timing are unchanged.
 */
async function existingDynamicSqlNotice(root: string, excludeFile: string, config: Config, payload: any): Promise<string | undefined> {
  if (!config.notifyExistingDynamicSql) return undefined;
  const sessionKey = String(payload.session_id ?? payload.conversation_id ?? "unknown-session");
  if (fs.existsSync(noticePath(sessionKey, root))) return undefined;
  const { sqlFiles } = discoverFiles(["."], root);
  if (sqlFiles.length === 0) return undefined;
  const excludeRel = toPosix(path.relative(root, excludeFile));
  const res = await runCheck({ cwd: root, sqlFiles, otherFiles: [], config, useBaseline: true });
  const findings = res.findings.filter(
    (f) => f.ruleId === "dynamic_sql_injection" && !f.ignored && (config.notifyExistingDynamicSqlIncludeBaseline || !f.baselined) && f.file !== excludeRel,
  );
  if (findings.length === 0) return undefined;
  if (!claimNotice(sessionKey, root)) return undefined;
  const shown = findings.slice(0, 5).map((f) => `${f.file}:${f.line}`).join(", ");
  const more = findings.length > 5 ? ` and ${findings.length - 5} more` : "";
  return `Separate from this change, dynamic_sql_injection findings remain in ${shown}${more}. Whether to fix them depends on the request, but mention in the PR description that they remain.`;
}

async function checkPatch({ files, renamed }: Patch, root: string): Promise<HookOutcome> {
  const groups = new Map<string, Map<string, string>>();
  const warnings: Finding[] = [];
  const findings: Finding[] = [];
  for (const [file, content] of files) {
    if (!isCheckable(file)) continue;
    const dir = path.dirname(file);
    if (!groups.has(dir)) groups.set(dir, new Map());
    if (content === null) {
      if (renamed.has(file)) continue;
      if (/\/supabase\/migrations\/[^/]+\.sql$/.test(toPosix(file))) {
        const config = configFor(dir, root);
        if (isIgnoredPath(file, config)) continue;
        const deletion = migrationDeletion(toPosix(path.relative(root, file)));
        const list = decide([deletion], config.failOn) === "deny" ? findings : warnings;
        list.push(deletion);
      }
      continue;
    }
    groups.get(dir)!.set(file, content);
  }
  for (const [dir, overrides] of groups) {
    const config = configFor(dir, root);
    const sb = toPosix(dir).endsWith("/supabase/migrations") ? findSupabaseRoot(dir, root) : undefined;
    // Removing protection can put a new finding on an earlier, untouched CREATE TABLE.
    const existing = sb ? migrationFiles(sb).filter(file => inProject(root, file)) : [];
    const sqlFiles = existing.filter(file => !files.has(file));
    const res = await runCheck({ cwd: root, config, localBaseline: true, overrides, sqlFiles, otherFiles: [] });
    const active = activeFindings(res.findings);
    if (!active.length) continue;

    const previous = [...overrides.keys()].filter(file => fs.existsSync(file));
    const known = new Map<string, number>();
    if (existing.length || previous.length) {
      const before = await runCheck({
        cwd: root, config, localBaseline: true,
        sqlFiles: [...existing, ...previous.filter(file => file.endsWith(".sql"))],
        otherFiles: previous.filter(file => !file.endsWith(".sql")),
      });
      for (const f of activeFindings(before.findings)) known.set(f.fingerprint, SEVERITY_RANK[f.severity]);
    }
    for (const f of active) {
      const blocking = SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn] || f.ignoreProblem;
      const touched = overrides.has(path.resolve(root, f.file));
      const unchanged = (known.get(f.fingerprint) ?? -1) >= SEVERITY_RANK[f.severity];
      if (unchanged && !(blocking && touched)) continue;
      if (blocking) findings.push(f);
      else if (f.severity === "medium") warnings.push(f);
    }
  }
  const target = [...files.keys()].map(file => toPosix(path.relative(root, file))).join(", ");
  if (!findings.length && warnings.length) return { phase: "pre", decision: "ask", findings: warnings, target, what: "edit" };
  const showFile = files.size > 1 || findings.some(f => !files.has(path.resolve(root, f.file)));
  const notice = warnings.length ? codexAdvice(warnings) : undefined;
  return { phase: "pre", decision: findings.length ? "deny" : "allow", findings, target, what: "edit", showFile, notice };
}

async function evaluate(action: Action, root: string, payload: any, dialect: Dialect): Promise<HookOutcome | undefined> {
  switch (action.kind) {
    case "patch":
      return checkPatch(action.patch, root);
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
      const config = loadConfig(path.dirname(abs), root);
      const notice = abs.endsWith(".sql") ? await existingDynamicSqlNotice(root, abs, config, payload) : undefined;
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: toPosix(path.relative(root, abs)), what: "write", notice };
    }
    case "shell": {
      // Claude Code reports the shell's current directory as the payload's top-level cwd.
      const cwd = [action.cwd, payload.cwd].find((d) => typeof d === "string" && path.isAbsolute(d)) ?? root;
      const config = configFor(cwd, root);
      const gitRoot = dialect === "codex" && fs.existsSync(path.join(root, ".git")) ? root : undefined;
      const verdict = await analyzeCommand(action.command, cwd, config, gitRoot);
      if (dialect === "codex" && verdict.decision !== "deny") {
        for (const { body, prefix } of shellPatches(action.command)) {
          try {
            const patchCwd = effectiveCwd(prefix.replaceAll("\n", ";"), cwd);
            const patch = await checkPatch(patchFiles(body, patchCwd, root), root);
            if (patch.decision === "deny") return patch;
            if (patch.decision === "ask") {
              verdict.decision = "ask";
              verdict.findings.push(...patch.findings);
            }
          } catch (err) {
            // A malformed patch must not erase a separate shell finding.
            process.stderr.write(`supabase-guardrails: skipped shell patch: ${String(err)}\n`);
          }
        }
      }
      // Only Claude Code runs the matching post-command check, so only it needs the snapshot.
      if (dialect === "claude" && verdict.decision !== "deny" && payload.hook_event_name === "PreToolUse") {
        await saveShellSnapshot(payload, root, cwd, action.command);
      }
      return {
        phase: "pre",
        decision: verdict.decision,
        findings: activeFindings(verdict.findings),
        target: action.command.slice(0, 120),
        what: "command",
        showFile: dialect === "codex" && verdict.findings.some(f => f.line > 0 && f.file.endsWith(".sql")),
      };
    }
    case "postshell": {
      const before = takeShellSnapshot(payload);
      if (!before) return undefined;
      // Search again for nested supabase folders: the command may have created one without a cd.
      // Only its migrations count as new: env files next to it were not recorded before the command,
      // so we cannot tell whether the command changed them.
      const created = nestedSupabaseRoots(before.root).filter((d) => !before.dirs.includes(d));
      const after = { ...watchedFiles(created, true), ...watchedFiles(before.dirs) };
      // Changed, new and deleted files: deleting the migration that enabled RLS opens the table too.
      const changed = [...new Set([...Object.keys(before.files), ...Object.keys(after)])].filter((f) => {
        const was = before.files[f];
        const now = after[f];
        return !was || !now || was[0] !== now[0] || was[1] !== now[1] || was[2] !== now[2];
      });
      if (changed.length === 0) return undefined;
      const touched = new Set(changed.map((f) => path.dirname(f)));
      const recheck = Object.keys(after).filter((f) => touched.has(path.dirname(f)));
      const now = await checkWatchedFiles(recheck, before.root);
      // A finding is old when its fingerprint was there before with at least the same severity.
      // A known finding whose severity went up is new: the same view statement turns from a warning
      // into an RLS bypass once the table it reads gets RLS.
      const rank = (sev: Finding["severity"] | undefined): number => (sev ? SEVERITY_RANK[sev] : SEVERITY_RANK.high);
      const known = before.known ?? [];
      const knownPrints = new Map(known.map((k) => [k[0], k[2]]));
      const nowPrints = new Set(now.map((f) => f.fingerprint));
      // The path is part of the fingerprint, so a renamed file gives new fingerprints. Old findings
      // from the re-checked folders that are gone under their old fingerprint can stand in for
      // them, one for one, by rule and message. Findings from folders that were not re-checked
      // cannot: they are still there and say nothing about this change.
      const gone = new Map<string, number[]>();
      for (const [print, key, sev, dir] of known) {
        if (nowPrints.has(print) || !touched.has(dir)) continue;
        gone.set(key, [...(gone.get(key) ?? []), rank(sev)]);
      }
      const fresh: Finding[] = [];
      // Most severe first: then a less severe finding cannot take the old match a more severe one needs.
      const bySeverity = [...now].sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
      for (const f of bySeverity) {
        if (knownPrints.has(f.fingerprint)) {
          if (SEVERITY_RANK[f.severity] > rank(knownPrints.get(f.fingerprint))) fresh.push(f);
          continue;
        }
        const ranks = gone.get(findingKey(f)) ?? [];
        // Use the least severe old finding that was at least as severe, so a more severe one stays
        // available for a later match. With none, this finding is new or got worse while moving; the
        // less severe old ones are left for other findings, so the result does not depend on the order.
        ranks.sort((a, b) => a - b);
        const i = ranks.findIndex((r) => r >= SEVERITY_RANK[f.severity]);
        if (i >= 0) ranks.splice(i, 1);
        else fresh.push(f);
      }
      const findings = fresh.filter((f) => f.severity !== "low");
      const files = [...new Set(findings.map((f) => f.file))];
      return { phase: "post", decision: findings.length ? "ask" : "allow", findings, target: `${files.join(", ")} (changed by the shell command)`, what: "write", showFile: true };
    }
    case "sql": {
      const cwd = dialect === "codex" ? path.resolve(payload.cwd || root) : root;
      const config = dialect === "codex" ? configFor(cwd, root) : loadConfig(root);
      // Cloud preToolUse payloads do not name the MCP server, but this hook only matches the
      // Supabase-shaped execute_sql/apply_migration tools. Their SQL is headed for a hosted
      // Supabase project even when the checked-out repository has no local supabase/ directory.
      const mcpConfig = { ...config, supabase: config.supabase ?? true };
      const label = action.tool === "apply_migration" ? `(MCP apply_migration${action.migrationName ? `: ${action.migrationName}` : ""})` : "(MCP execute_sql)";
      const sbRoot = findSupabaseRoot(cwd, root);
      const findings =
        action.tool === "apply_migration" && sbRoot
          ? await analyzeSqlText(action.sql, root, mcpConfig, { kind: "migration", label, supabaseRoot: sbRoot, remoteTarget: true })
          : await analyzeSqlText(action.sql, root, mcpConfig, { kind: "adhoc", label });
      const active = activeFindings(findings);
      const decision = decide(active, config.failOn);
      return {
        phase: "pre",
        decision: decision === "ask" && dialect !== "codex" ? "allow" : decision,
        findings: dialect === "codex" && decision === "deny" ? active : active.filter(f => f.severity !== "low"),
        target: label,
        what: "SQL",
      };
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
    ensureStateDir();
    if (Math.random() < 0.05) {
      const cutoff = Date.now() - 3600_000;
      for (const f of fs.readdirSync(dir)) {
        if (f.startsWith("notice-")) continue;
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

function codexAdvice(findings: Finding[]): string {
  return findings.map(f => {
    const where = f.line > 0 ? ` ${f.file}:${f.line}` : "";
    return `[${f.ruleId}]${where} ${f.message}\n${f.why}\n${f.fix}`;
  }).join("\n\n");
}

function render(dialect: Dialect, event: string, outcome: HookOutcome | undefined): HookResult {
  const isPreEvent = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
  if (!outcome || outcome.decision === "allow" || outcome.findings.length === 0) {
    if (outcome?.phase === "post" && outcome.notice) {
      if (dialect === "cursor") return { stdout: JSON.stringify({ additional_context: outcome.notice }), exitCode: 0, decision: "context" };
      const hookEventName = event === "PostToolUseFailure" ? event : "PostToolUse";
      return { stdout: JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext: outcome.notice } }), exitCode: 0, decision: "context" };
    }
    if (dialect === "cursor") return { stdout: isPreEvent ? JSON.stringify({ permission: "allow" }) : "{}", exitCode: 0, decision: "allow" };
    return { stdout: "", exitCode: 0, decision: "allow" };
  }

  if (outcome.phase === "post") {
    const hasHigh = outcome.findings.some((f) => f.severity === "high");
    let msg = formatAgentMessage(outcome.findings, { action: "warning", target: outcome.target, what: "write", showFile: outcome.showFile });
    if (outcome.notice) msg += `\n\n${outcome.notice}`;
    if (dialect === "cursor") return { stdout: JSON.stringify({ additional_context: msg }), exitCode: 0, decision: "context" };
    const hookEventName = event === "PostToolUseFailure" ? event : "PostToolUse";
    const out: any = { hookSpecificOutput: { hookEventName, additionalContext: msg } };
    if (hasHigh) Object.assign(out, { decision: "block", reason: msg });
    return { stdout: JSON.stringify(out), exitCode: 0, decision: "context" };
  }

  const action = outcome.decision === "deny" ? "blocked" : "warning";
  let agentMessage = formatAgentMessage(outcome.findings, { action, target: outcome.target, what: outcome.what, showFile: outcome.showFile });
  if (outcome.notice) agentMessage += `\n\n${outcome.notice}`;
  const userMessage = formatUserMessage(outcome.findings, action);

  if (dialect === "codex" && outcome.decision === "ask") {
    const additionalContext = codexAdvice(outcome.findings);
    return {
      stdout: JSON.stringify({ systemMessage: userMessage, hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext } }),
      exitCode: 0,
      decision: "context",
    };
  }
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
  let dialect: Dialect = detectDialect({}, opts.hint);
  let event = "";
  try {
    payload = stdin.trim() ? JSON.parse(stdin) : {};
    dialect = detectDialect(payload, opts.hint);
    event = payload.hook_event_name ?? "";
    const pre = CURSOR_PRE_EVENTS.has(event) || event === "PreToolUse";
    const filePath = parseMaybeJson(payload.tool_input)?.file_path;
    const root = dialect === "codex"
      ? codexRoot(path.resolve(payload.cwd || process.cwd()))
      : projectRoot(payload, typeof filePath === "string" ? filePath : undefined);
    const action = normalize(payload, dialect, root);
    // beforeShellExecution shares tool_use_id with preToolUse but is the only Cursor event that
    // enforces "ask", so it is deduplicated separately.
    const phase = event === "beforeShellExecution" ? "shell" : pre ? "pre" : "post";
    if (action.kind === "none" || (dialect !== "codex" && !claimOnce(payload, phase))) {
      return render(dialect, event, undefined);
    }
    const outcome = await evaluate(action, root, payload, dialect);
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

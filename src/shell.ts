import * as fs from "node:fs";
import * as path from "node:path";
import { activeFindings, runCheck } from "./check";
import type { Config } from "./config";
import { findSupabaseRoot, isSupabaseProject, migrationFiles } from "./project";
import { ruleInfo } from "./rules/catalog";
import { SEVERITY_RANK, type Finding, type Severity } from "./types";

export type Decision = "allow" | "ask" | "deny";

export interface Verdict {
  decision: Decision;
  findings: Finding[];
}

const SQL_KEYWORDS = /\b(drop|truncate|delete|update|alter|create|grant|revoke|insert)\b/i;
export const COMMAND_LABEL = "(shell command)";

function commandFinding(ruleId: string, message: string, fix: string): Finding {
  const info = ruleInfo(ruleId);
  return { ruleId, severity: info.severity, file: COMMAND_LABEL, line: 0, message, why: info.why, fix, fingerprint: ruleId };
}

export function decide(findings: Finding[], failOn: Severity): Decision {
  const active = activeFindings(findings);
  if (active.some((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[failOn])) return "deny";
  if (active.some((f) => f.severity === "medium")) return "ask";
  return "allow";
}

/** Pulls SQL out of `psql -c "..."`, heredocs, piped echo strings and `-f file.sql`. */
export function extractSql(command: string, cwd: string): string[] {
  const out: string[] = [];
  let rest = command;
  for (const m of command.matchAll(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n([\s\S]*?)\n\s*\2\b/g)) {
    out.push(m[3]);
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g)) {
    const s = m[1] !== undefined ? m[1].replace(/\\(["\\$`])/g, "$1") : m[2];
    if (SQL_KEYWORDS.test(s) && /\s/.test(s.trim())) out.push(s);
  }
  for (const m of rest.matchAll(/(?:^|\s)(?:-f|--file(?:=|\s+))\s*([^\s;&|]+\.sql)\b/g)) {
    const file = path.resolve(cwd, m[1].replace(/^['"]|['"]$/g, ""));
    try {
      out.push(fs.readFileSync(file, "utf8"));
    } catch {
      // Missing file: psql will fail on its own.
    }
  }
  return out.filter((s) => SQL_KEYWORDS.test(s));
}

/**
 * The nearest folder at or above `dir` that is a Supabase project. A command often runs from a
 * subfolder (`src/lib`, or after `cd docs`), which has no `supabase` folder of its own: without
 * this walk the Supabase rules would be off there, and `psql -c "... disable row level security"`
 * would pass.
 */
function supabaseProjectDir(dir: string): string | undefined {
  let d = path.resolve(dir);
  for (;;) {
    if (isSupabaseProject(d)) return d;
    const up = path.dirname(d);
    if (up === d) return undefined;
    d = up;
  }
}

export async function analyzeSqlText(
  sql: string,
  cwd: string,
  config: Config,
  mode: { kind: "adhoc"; label: string } | { kind: "migration"; label: string; supabaseRoot: string },
): Promise<Finding[]> {
  if (mode.kind === "adhoc") {
    const project = supabaseProjectDir(cwd) ?? cwd;
    // A file under `supabase/` is checked with the schemas that project's config.toml exposes: that
    // is the best information there is about the database the SQL will reach.
    const sbDir = path.join(project, "supabase");
    const virtual = path.join(fs.existsSync(sbDir) ? sbDir : project, "__guardrails_adhoc__.sql");
    const res = await runCheck({
      cwd: project,
      sqlFiles: [],
      otherFiles: [],
      config: { ...config, ignorePaths: [] },
      overrides: new Map([[virtual, sql]]),
      onlyFiles: new Set([virtual]),
      adhocFiles: new Set([virtual]),
      useBaseline: false,
      // The SQL runs against a database directly, and that may be the hosted one (`psql "$DATABASE_URL"`,
      // MCP execute_sql). `[api] enabled = false` in the local config.toml says nothing about it, so it
      // does not lower the findings here, the same as before `supabase db push`.
      remoteTarget: true,
    });
    return res.findings.map((f) => ({ ...f, file: mode.label }));
  }
  const existing = migrationFiles(mode.supabaseRoot);
  const virtual = path.join(mode.supabaseRoot, "supabase", "migrations", "99999999999999_guardrails_pending.sql");
  const res = await runCheck({
    cwd,
    sqlFiles: existing,
    otherFiles: [],
    config,
    overrides: new Map([[virtual, sql]]),
    onlyFiles: new Set([virtual]),
    useBaseline: false,
  });
  return res.findings.map((f) => ({ ...f, file: mode.label }));
}

/**
 * `cd -P dir` and `cd -- dir`: flags and the end-of-options marker come before the target.
 * Only spaces and tabs may follow them: a newline ends the command (`cd -P` alone goes home).
 */
const CD_FLAGS = String.raw`(?:-[LPe@]+[ \t]+)*(--[ \t]+)?`;
const CD_STRICT = new RegExp(String.raw`(?:^|&&|;|\|\|)\s*cd\s+${CD_FLAGS}("[^"]+"|'[^']+'|[^\s;&|]+)`, "g");
/** Also: cd on its own line, in a subshell or group, pushd, and `git -C dir`. */
const CD_LOOSE = new RegExp(String.raw`(?:(?:^|&&|;|\||\n|\(|\{)\s*(?:cd|pushd)\s+${CD_FLAGS}|\bgit\s+-C\s+)("[^"]+"|'[^']+'|[^\s;&|)}]+)`, "g");

/** `m` is a match of CD_STRICT or CD_LOOSE: group 1 is the end-of-options marker, group 2 the target. */
function cdTarget(m: RegExpMatchArray): string | undefined {
  const target = m[2].replace(/^["']|["']$/g, "");
  // `cd -`, and a flag with nothing after it (`cd -P` alone goes home), name no directory.
  // After `--` the word is a directory whatever it looks like: `cd -- -P` enters a folder called -P.
  // A lone dash is the exception: `cd -- -` still goes back to the previous folder.
  if (target === "-" || (!m[1] && /^(?:-[LPe@]*|--)$/.test(target))) return undefined;
  return target.startsWith("~") || target.includes("$") ? undefined : target;
}

/** Every directory a command works in, in order: the starting one, then each `cd` target. */
export function visitedDirs(command: string, cwd: string): string[] {
  const dirs = [cwd];
  let dir = cwd;
  for (const m of command.matchAll(CD_STRICT)) {
    const target = cdTarget(m);
    if (target === undefined) continue;
    dir = path.resolve(dir, target);
    dirs.push(dir);
  }
  return dirs;
}

/**
 * Directories a command may work in, for deciding what to watch. It also follows forms whose effect
 * is temporary (subshells, pushd/popd, `git -C`). We do not parse the shell, so we cannot tell when
 * such a move ends: each target is resolved from every directory seen so far, and all results are
 * returned. Watching a folder too many is harmless.
 */
export function possibleDirs(command: string, cwd: string, max = 64): string[] {
  const targets = [...command.matchAll(CD_LOOSE)].map((m) => cdTarget(m)).filter((t): t is string => t !== undefined);
  // First the two likely readings of every target: from the start, and as a plain chain of moves.
  // They are few, so no target named in the command is ever left out.
  const dirs = new Set([cwd]);
  let chain = cwd;
  for (const target of targets) {
    dirs.add(path.resolve(cwd, target));
    chain = path.resolve(chain, target);
    dirs.add(chain);
  }
  // Then the other combinations, for moves that ended with a subshell, up to a limit.
  const seen = new Set([cwd]);
  for (const target of targets) {
    for (const from of [...seen]) {
      if (dirs.size >= max && seen.size >= max) break;
      const next = path.resolve(from, target);
      seen.add(next);
      if (dirs.size < max) dirs.add(next);
    }
  }
  return [...dirs];
}

/** Agents prefix most commands with `cd <dir> &&`; paths in the rest of the command are relative to that. */
export function effectiveCwd(command: string, cwd: string): string {
  const dirs = visitedDirs(command, cwd);
  return dirs[dirs.length - 1];
}

/**
 * A database client or the Supabase CLI where a command starts: at the beginning, or after `&&`,
 * `;`, `|`, a newline or an opening bracket, with optional `VAR=value` and `npx`-style prefixes.
 * The same word as an argument is not an operation: `cd supabase` and `ls supabase` only name a folder.
 */
const OPERATION = /(?:^|&&|;|\||\n|\(|\{)\s*(?:\w+=\S*\s+)*(?:(?:npx|bunx|pnpx)\s+(?:-\S+\s+)*|(?:pnpm|yarn)\s+(?:dlx\s+|exec\s+)?|sudo\s+)?(?:psql|pgcli|supabase)(?![\w./-])/;

/**
 * The directory in effect where the command starts doing something we check. For the usual
 * `cd dir && psql ...` that is `dir`. For `psql ... && cd dir` it is the starting directory: the
 * later move must not decide which project, or which config file, the SQL is checked against.
 * Text inside quotes is skipped when looking for the operation (`echo "run psql" && cd dir && psql`).
 * When no operation is found this way (`docker exec db psql`, `rm supabase/migrations/x.sql`), the
 * last directory is used, as for any other command.
 */
export function operationCwd(command: string, cwd: string): string {
  const unquoted = command.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, (q) => " ".repeat(q.length));
  const at = unquoted.search(OPERATION);
  if (at < 0) return effectiveCwd(command, cwd);
  let dir = cwd;
  for (const m of command.matchAll(CD_STRICT)) {
    if ((m.index ?? 0) >= at) break;
    const target = cdTarget(m);
    if (target !== undefined) dir = path.resolve(dir, target);
  }
  return dir;
}

export async function analyzeCommand(command: string, hookCwd: string, config: Config): Promise<Verdict> {
  const findings: Finding[] = [];
  const cmd = command.replace(/\\\n/g, " ");
  const cwd = operationCwd(cmd, hookCwd);

  if (/\bsupabase\s+(?:[^\n;&|]*\s)?db\s+reset\b/.test(cmd) && /--(linked|db-url)\b/.test(cmd)) {
    findings.push(
      commandFinding(
        "remote_db_reset",
        "This command resets your remote Supabase database: all tables and rows are deleted.",
        "Do not run this from the agent. Reset only the local database with:\n  supabase db reset\nIf the user really wants a remote reset, they should take a backup and run it themselves.",
      ),
    );
  }

  if (/\bsupabase\s+(?:[^\n;&|]*\s)?db\s+push\b/.test(cmd) && !/--dry-run\b/.test(cmd)) {
    const root = findSupabaseRoot(cwd, path.parse(cwd).root);
    if (root) {
      const res = await runCheck({ cwd, sqlFiles: migrationFiles(root), otherFiles: [], config, remoteTarget: true });
      const blocking = activeFindings(res.findings).filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[config.failOn]);
      if (blocking.length > 0) {
        const list = blocking.slice(0, 8).map((f) => `  - ${f.file}:${f.line} ${f.ruleId}: ${f.message}`).join("\n");
        findings.push(
          commandFinding(
            "unsafe_db_push",
            `Your migrations still contain ${blocking.length} high-severity problem${blocking.length === 1 ? "" : "s"}, and db push would apply them to the live database:\n${list}`,
            "Fix the migrations first (run: npx supabase-guardrails check supabase/migrations for copy-paste fixes), then push again.\nYou can always preview with: supabase db push --dry-run",
          ),
        );
      }
    }
  }

  const deleted = cmd.match(/\b(?:rm|git\s+rm|unlink|del)\b[^;&|\n]*?\bsupabase\/migrations\/[^\s;&|]*/);
  if (deleted) {
    findings.push(
      commandFinding(
        "migration_file_deleted",
        `Deletes migration file(s): ${deleted[0].trim()}`,
        "If the migration was already applied (locally or remotely), keep the file and write a new migration that reverses it.\nIf it was never applied anywhere, deleting it is fine.",
      ),
    );
  }

  // Writing a migration through the shell (cat > file <<EOF, tee, echo >>) gets the same check as a file write.
  const written = cmd.match(/(?:>>?|\btee\s+(?:-a\s+)?)\s*['"]?([^\s'";&|]*supabase\/migrations\/[^\s'";&|]+\.sql)/);
  if (written) {
    const target = path.resolve(cwd, written[1]);
    const root = findSupabaseRoot(path.dirname(target), path.parse(target).root);
    const sql = extractSql(cmd, cwd).join(";\n");
    if (root && sql.trim()) {
      const label = path.relative(cwd, target).split(path.sep).join("/");
      findings.push(...(await analyzeSqlText(sql, cwd, config, { kind: "migration", label, supabaseRoot: root })));
    }
  } else if (/\b(psql|pgcli)\b|\bsupabase\b[^\n]*\bdb\b|\bdb\s+query\b/.test(cmd)) {
    const sql = extractSql(cmd, cwd).join(";\n");
    if (sql.trim()) findings.push(...(await analyzeSqlText(sql, cwd, config, { kind: "adhoc", label: COMMAND_LABEL })));
  }

  return { decision: decide(findings, config.failOn), findings };
}

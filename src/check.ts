import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { isIgnoredPath, loadConfig, type Config } from "./config";
import {
  discoverFiles,
  groupSqlFiles,
  isGitIgnored,
  isSupabaseProject,
  projectHints,
  readApiDisabled,
  readExposedSchemas,
  toPosix,
} from "./project";
import { RULES_BY_ID } from "./rules/catalog";
import { scanSecrets } from "./secrets/scan";
import { analyzeSql } from "./sql/analyzer";
import { initParser } from "./sql/parser";
import { SEVERITY_RANK, type Finding, type RawFinding, type Severity } from "./types";

export interface RunOptions {
  cwd: string;
  sqlFiles: string[];
  otherFiles: string[];
  config?: Config;
  /** Proposed contents that replace (or add) files on disk, keyed by absolute path. Used by hooks. */
  overrides?: Map<string, string>;
  /** Only report findings located in these absolute paths. */
  onlyFiles?: Set<string>;
  useBaseline?: boolean;
  /** Treat SQL in `overrides` as ad-hoc statements (psql / MCP) rather than migrations. */
  adhocFiles?: Set<string>;
  /** The SQL is about to reach the hosted project (db push), so a locally disabled API does not count. */
  remoteTarget?: boolean;
}

export interface CheckResult {
  findings: Finding[];
  config: Config;
  filesChecked: number;
}

const IGNORE_RE = /(?:--|\/\/|#|\/\*|<!--)\s*guardrails-ignore\s+([a-z0-9_]+(?:\s*,\s*[a-z0-9_]+)*)\s*(?::\s*(.*?))?\s*(?:\*\/|-->)?\s*$/i;

interface IgnoreDirective {
  rules: string[];
  reason: string;
}

export function parseIgnoreDirectives(content: string): Map<number, IgnoreDirective> {
  const out = new Map<number, IgnoreDirective>();
  content.split("\n").forEach((line, i) => {
    const m = line.match(IGNORE_RE);
    if (m) out.set(i + 1, { rules: m[1].split(",").map((r) => r.trim().toLowerCase()), reason: (m[2] ?? "").trim() });
  });
  return out;
}

export function activeFindings(findings: Finding[]): Finding[] {
  return findings.filter((f) => !f.ignored && !f.baselined);
}

export function failing(findings: Finding[], failOn: Severity): Finding[] {
  return activeFindings(findings).filter((f) => SEVERITY_RANK[f.severity] >= SEVERITY_RANK[failOn]);
}

export function loadBaseline(config: Config): Set<string> {
  const file = path.resolve(config.dir, config.baseline);
  if (!fs.existsSync(file)) return new Set();
  try {
    const json = JSON.parse(fs.readFileSync(file, "utf8"));
    return new Set((json.findings ?? []).map((f: { fingerprint: string }) => f.fingerprint));
  } catch {
    return new Set();
  }
}

function readFile(abs: string, overrides?: Map<string, string>): string | undefined {
  if (overrides?.has(abs)) return overrides.get(abs);
  try {
    return fs.readFileSync(abs, "utf8");
  } catch {
    return undefined;
  }
}

export async function runCheck(opts: RunOptions): Promise<CheckResult> {
  await initParser();
  const cwd = path.resolve(opts.cwd);
  const config = opts.config ?? loadConfig(cwd);
  const rel = (abs: string): string => toPosix(path.relative(cwd, abs)) || path.basename(abs);
  const contents = new Map<string, string>();
  const include = (abs: string): boolean => !isIgnoredPath(abs, config);

  const sqlFiles = new Set(opts.sqlFiles.filter(include));
  const otherFiles = new Set(opts.otherFiles.filter(include));
  for (const abs of opts.overrides?.keys() ?? []) {
    if (!include(abs)) continue;
    if (abs.endsWith(".sql")) sqlFiles.add(abs);
    else otherFiles.add(abs);
  }

  const raw: RawFinding[] = [];
  const projectSupabase = config.supabase ?? isSupabaseProject(cwd);

  for (const group of groupSqlFiles([...sqlFiles])) {
    const inputs = group.files
      .map((f) => {
        const content = readFile(f.abs, opts.overrides);
        if (content === undefined) return undefined;
        contents.set(rel(f.abs), content);
        return { path: rel(f.abs), content, kind: opts.adhocFiles?.has(f.abs) ? ("adhoc" as const) : f.kind };
      })
      .filter((x): x is NonNullable<typeof x> => x !== undefined);
    const supabase = config.supabase ?? (group.supabaseRoot ? true : projectSupabase);
    const exposedSchemas = config.exposedSchemas ?? (group.supabaseRoot ? readExposedSchemas(group.supabaseRoot) : ["public"]);
    const apiDisabled = !opts.remoteTarget && group.supabaseRoot !== undefined && readApiDisabled(group.supabaseRoot);
    raw.push(...analyzeSql(inputs, { supabase, exposedSchemas, apiDisabled }));
    for (const input of inputs) raw.push(...scanSecrets(input.path, input.content, { clientSourceDirs: [] }));
  }

  if (otherFiles.size > 0) {
    const hints = projectHints(cwd, cwd);
    for (const abs of otherFiles) {
      const content = readFile(abs, opts.overrides);
      if (content === undefined) continue;
      contents.set(rel(abs), content);
      raw.push(...scanSecrets(rel(abs), content, hints, () => isGitIgnored(abs)));
    }
  }

  const only = opts.onlyFiles ? new Set([...opts.onlyFiles].map(rel)) : undefined;
  const baseline = opts.useBaseline === false ? new Set<string>() : loadBaseline(config);
  const directivesCache = new Map<string, Map<number, IgnoreDirective>>();
  const seen = new Map<string, number>();
  const findings: Finding[] = [];

  for (const r of raw) {
    const override = config.rules[r.ruleId];
    if (override === "off") continue;
    const severity: Severity = override ?? r.severity;
    const base = `${r.ruleId}\0${r.file}\0${r.anchor}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const fingerprint = createHash("sha1").update(`${base}\0${n}`).digest("hex").slice(0, 16);
    if (only && !only.has(r.file)) continue;

    const finding: Finding = {
      ruleId: r.ruleId,
      severity,
      file: r.file,
      line: r.line,
      message: r.message,
      why: r.why ?? RULES_BY_ID.get(r.ruleId)?.why ?? "",
      fix: r.fix,
      fingerprint,
    };

    let directives = directivesCache.get(r.file);
    if (!directives) {
      directives = parseIgnoreDirectives(contents.get(r.file) ?? "");
      directivesCache.set(r.file, directives);
    }
    for (let line = r.ignoreRange[0]; line <= r.ignoreRange[1]; line++) {
      const d = directives.get(line);
      if (!d || !d.rules.includes(r.ruleId)) continue;
      if (d.reason.length >= 3) finding.ignored = { reason: d.reason };
      else finding.ignoreProblem = `An ignore comment for ${r.ruleId} was found on line ${line}, but it has no reason. Write it as: -- guardrails-ignore ${r.ruleId}: <why this is safe>`;
      break;
    }
    if (baseline.has(fingerprint)) finding.baselined = true;
    findings.push(finding);
  }

  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return { findings, config, filesChecked: sqlFiles.size + otherFiles.size };
}

export async function checkTargets(targets: string[], cwd: string, extra: Partial<RunOptions> = {}): Promise<CheckResult> {
  const config = extra.config ?? loadConfig(cwd);
  const { sqlFiles, otherFiles } = discoverFiles(targets.length ? targets : ["."], cwd);
  return runCheck({ cwd, sqlFiles, otherFiles, config, ...extra });
}

import * as fs from "node:fs";
import * as path from "node:path";
import type { Severity } from "./types";

export const CONFIG_FILE = "supabase-guardrails.json";
export const DEFAULT_BASELINE_FILE = ".supabase-guardrails-baseline.json";

export interface Config {
  /** Schemas reachable through the Supabase API. Default: read from supabase/config.toml, else ["public"]. */
  exposedSchemas?: string[];
  /** Glob patterns (relative to the config file) that are never checked. */
  ignorePaths: string[];
  /** Per-rule override: a severity, or "off". */
  rules: Record<string, Severity | "off">;
  /** Minimum severity that fails `check` (and blocks in hooks). Default "high". */
  failOn: Severity;
  baseline: string;
  /** Force Supabase rules on/off. Default: auto-detect. */
  supabase?: boolean;
  /** Directory the config was loaded from (absolute). */
  dir: string;
}

export function defaultConfig(dir: string): Config {
  return { ignorePaths: [], rules: {}, failOn: "high", baseline: DEFAULT_BASELINE_FILE, dir };
}

const SEVERITIES = ["high", "medium", "low"];

/**
 * Reads one config file. Without `onProblem` a broken file throws, which is right for `check`: the
 * user is there to fix it. Hooks pass `onProblem` instead: a broken file must not switch the checks
 * off, so the bad parts are dropped, the defaults are used for them, and the problem is reported.
 */
function readConfig(file: string, dir: string, onProblem?: (problem: string) => void): Config {
  let raw: any;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (err) {
    const why = (err as Error)?.message ?? String(err);
    if (!onProblem) throw new Error(`${file} could not be read: ${why}`);
    onProblem(`${file} could not be read (${why}). The default settings are used.`);
    return defaultConfig(dir);
  }
  if (onProblem) {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) {
      onProblem(`${file} must contain a JSON object. The default settings are used.`);
      return defaultConfig(dir);
    }
    const drop = (key: string, expected: string): void => {
      onProblem(`${file}: "${key}" must be ${expected}. The default is used for it.`);
      raw = { ...raw };
      delete raw[key];
    };
    if (raw.failOn !== undefined && !SEVERITIES.includes(raw.failOn)) drop("failOn", `"high", "medium" or "low"`);
    if (raw.ignorePaths !== undefined && !(Array.isArray(raw.ignorePaths) && raw.ignorePaths.every((g: unknown) => typeof g === "string"))) {
      drop("ignorePaths", "a list of strings");
    }
    if (raw.rules !== undefined && (raw.rules === null || typeof raw.rules !== "object" || Array.isArray(raw.rules))) drop("rules", "an object");
    // One mistyped level (`"hihg"`) would otherwise silence that rule: it has no rank, so it never blocks.
    for (const [rule, level] of Object.entries(raw.rules ?? {})) {
      if (SEVERITIES.includes(level as string) || level === "off") continue;
      onProblem(`${file}: rule "${rule}" must be "high", "medium", "low" or "off". The rule's own severity is used.`);
      raw = { ...raw, rules: { ...raw.rules } };
      delete raw.rules[rule];
    }
    if (raw.baseline !== undefined && typeof raw.baseline !== "string") drop("baseline", "a file name");
    if (raw.supabase !== undefined && typeof raw.supabase !== "boolean") drop("supabase", "true or false");
    if (raw.exposedSchemas !== undefined && !(Array.isArray(raw.exposedSchemas) && raw.exposedSchemas.every((s: unknown) => typeof s === "string"))) {
      drop("exposedSchemas", "a list of strings");
    }
  }
  return {
    ...defaultConfig(dir),
    ...raw,
    ignorePaths: raw.ignorePaths ?? [],
    rules: raw.rules ?? {},
    dir,
  };
}

/**
 * Finds the nearest config file walking up from `start`, stopping at `stopAt` (inclusive).
 * See `readConfig` for what `onProblem` changes.
 */
export function loadConfig(start: string, stopAt?: string, onProblem?: (problem: string) => void): Config {
  let dir = path.resolve(start);
  const stop = stopAt ? path.resolve(stopAt) : path.parse(dir).root;
  for (;;) {
    const file = path.join(dir, CONFIG_FILE);
    if (fs.existsSync(file)) return readConfig(file, dir, onProblem);
    if (dir === stop || path.dirname(dir) === dir) break;
    dir = path.dirname(dir);
  }
  return defaultConfig(path.resolve(stopAt ?? start));
}

/** Converts a gitignore-style glob (`**`, `*`, `?`) to a RegExp over forward-slash paths. */
export function globToRegExp(glob: string): RegExp {
  let g = glob.replace(/\\/g, "/").replace(/^\.\//, "");
  if (g.endsWith("/")) g += "**";
  let re = "";
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "*") {
      if (g[i + 1] === "*") {
        const slash = g[i + 2] === "/";
        re += slash ? "(?:.*/)?" : ".*";
        i += slash ? 2 : 1;
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const anchored = g.includes("/") ? `^${re}` : `(?:^|/)${re}`;
  return new RegExp(`${anchored}(?:/.*)?$`);
}

export function isIgnoredPath(absFile: string, config: Config): boolean {
  if (config.ignorePaths.length === 0) return false;
  const rel = path.relative(config.dir, absFile).split(path.sep).join("/");
  if (rel.startsWith("..")) return false;
  return config.ignorePaths.some((g) => globToRegExp(g).test(rel));
}

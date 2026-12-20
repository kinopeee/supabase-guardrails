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
  /** After a successful SQL write, tell the agent once per session about unrelated dynamic SQL findings. Default false. */
  notifyExistingDynamicSql: boolean;
  /** Include findings hidden by the baseline in that one-time notice. Default false. */
  notifyExistingDynamicSqlIncludeBaseline: boolean;
  /** Directory the config was loaded from (absolute). */
  dir: string;
}

export function defaultConfig(dir: string): Config {
  return { ignorePaths: [], rules: {}, failOn: "high", baseline: DEFAULT_BASELINE_FILE, notifyExistingDynamicSql: false, notifyExistingDynamicSqlIncludeBaseline: false, dir };
}

/** Finds the nearest config file walking up from `start`, stopping at `stopAt` (inclusive). */
export function loadConfig(start: string, stopAt?: string): Config {
  let dir = path.resolve(start);
  const stop = stopAt ? path.resolve(stopAt) : path.parse(dir).root;
  for (;;) {
    const file = path.join(dir, CONFIG_FILE);
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      return {
        ...defaultConfig(dir),
        ...raw,
        ignorePaths: raw.ignorePaths ?? [],
        rules: raw.rules ?? {},
        dir,
      };
    }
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

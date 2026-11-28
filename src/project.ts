import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { isCodeFile, isEnvFile, type ProjectHints } from "./secrets/scan";
import type { SqlContextKind } from "./types";

const SKIP_DIRS = new Set([
  "node_modules", ".git", "dist", "build", ".next", ".nuxt", ".output", ".svelte-kit", ".vercel",
  ".turbo", ".cache", "coverage", "out", "vendor", ".expo", "ios", "android", ".venv", "venv", "__pycache__",
]);
const MAX_FILE_BYTES = 512 * 1024;

export interface SqlGroup {
  /** Files analyzed together, in order (a migrations folder is one group). */
  files: Array<{ abs: string; kind: SqlContextKind }>;
  supabaseRoot?: string;
}

export interface SupabaseProject {
  /** Directory that contains the `supabase/` folder. */
  root: string;
  exposedSchemas: string[];
}

export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

function apiSection(supabaseRoot: string): string | undefined {
  const file = path.join(supabaseRoot, "supabase", "config.toml");
  if (!fs.existsSync(file)) return undefined;
  const toml = fs.readFileSync(file, "utf8");
  return toml.match(/^\[api\]\s*$([\s\S]*?)(?=^\[|$(?![\s\S]))/m)?.[1];
}

/** `[api] enabled = false` in supabase/config.toml: the Data API (PostgREST) is off locally. */
export function readApiDisabled(supabaseRoot: string): boolean {
  return /^\s*enabled\s*=\s*false\b/m.test(apiSection(supabaseRoot) ?? "");
}

/** Reads `[api] schemas = [...]` from supabase/config.toml. */
export function readExposedSchemas(supabaseRoot: string): string[] {
  const m = apiSection(supabaseRoot)?.match(/^\s*schemas\s*=\s*\[([^\]]*)\]/m);
  if (!m) return ["public"];
  const schemas = [...m[1].matchAll(/["']([^"']+)["']/g)].map((x) => x[1]).filter((s) => s !== "graphql_public");
  return schemas.length ? schemas : ["public"];
}

/** Walks up from `dir` to find the folder that contains `supabase/`. */
export function findSupabaseRoot(dir: string, stopAt: string): string | undefined {
  let d = path.resolve(dir);
  const stop = path.resolve(stopAt);
  for (;;) {
    if (fs.existsSync(path.join(d, "supabase")) && fs.statSync(path.join(d, "supabase")).isDirectory()) return d;
    if (d === stop || path.dirname(d) === d) return undefined;
    d = path.dirname(d);
  }
}

/**
 * Folders under `root` that contain a `supabase/` folder (monorepos keep it in apps/web and the like).
 * The walk is shallow and capped so a hook call stays fast.
 */
export function nestedSupabaseRoots(root: string, maxDepth = 3, maxDirs = 2000): string[] {
  return searchSupabaseRoots(root, maxDepth, maxDirs).roots;
}

/**
 * The same search, and whether it stopped at the folder limit. A search that was cut short did not
 * see the whole project, so two such searches can return different folders for the same project.
 */
export function searchSupabaseRoots(root: string, maxDepth = 3, maxDirs = 2000): { roots: string[]; cutShort: boolean } {
  const out: string[] = [];
  let seen = 0;
  const visit = (dir: string, depth: number): void => {
    if (++seen > maxDirs) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const sub = entries.filter((e) => e.isDirectory()).map((e) => e.name);
    if (sub.includes("supabase")) out.push(dir);
    if (depth >= maxDepth) return;
    for (const name of sub) {
      if (SKIP_DIRS.has(name) || name.startsWith(".") || name === "supabase") continue;
      visit(path.join(dir, name), depth + 1);
    }
  };
  visit(path.resolve(root), 0);
  return { roots: out, cutShort: seen > maxDirs };
}

function listDir(dir: string): string[] {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

export function migrationFiles(supabaseRoot: string): string[] {
  const dir = path.join(supabaseRoot, "supabase", "migrations");
  return listDir(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => path.join(dir, f));
}

function sqlFilesUnder(dir: string): string[] {
  const out: string[] = [];
  const visit = (d: string): void => {
    for (const name of listDir(d).sort()) {
      const abs = path.join(d, name);
      let st: fs.Stats;
      try {
        st = fs.statSync(abs);
      } catch {
        continue;
      }
      if (st.isDirectory()) visit(abs);
      else if (name.endsWith(".sql")) out.push(abs);
    }
  };
  visit(dir);
  return out;
}

/** Groups SQL files so migrations are replayed together and in order. */
export function groupSqlFiles(sqlFiles: string[]): SqlGroup[] {
  const groups: SqlGroup[] = [];
  const byMigrationsDir = new Map<string, SqlGroup>();
  for (const abs of sqlFiles) {
    const posix = toPosix(abs);
    const mig = posix.match(/^(.*)\/supabase\/migrations\/[^/]+\.sql$/);
    if (mig) {
      const root = mig[1];
      let g = byMigrationsDir.get(root);
      if (!g) {
        g = { files: [], supabaseRoot: path.resolve(root) };
        byMigrationsDir.set(root, g);
        groups.push(g);
      }
      g.files.push({ abs, kind: "migration" });
      continue;
    }
    const isSeed = /(^|\/)seed[^/]*\.sql$/.test(posix) || /\/supabase\/seeds?\//.test(posix);
    const sbRoot = posix.match(/^(.*)\/supabase\//)?.[1];
    groups.push({ files: [{ abs, kind: isSeed ? "seed" : "migration" }], supabaseRoot: sbRoot ? path.resolve(sbRoot) : undefined });
  }
  for (const g of groups) g.files.sort((a, b) => path.basename(a.abs).localeCompare(path.basename(b.abs)));
  return groups;
}

function gitFiles(root: string): string[] | undefined {
  const r = spawnSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || r.error) return undefined;
  return r.stdout.split("\0").filter(Boolean).map((f) => path.join(root, f));
}

function walkFiles(root: string, maxDepth = 12): string[] {
  const out: string[] = [];
  const visit = (d: string, depth: number): void => {
    if (depth > maxDepth) return;
    for (const name of listDir(d)) {
      if (SKIP_DIRS.has(name)) continue;
      const abs = path.join(d, name);
      let st: fs.Stats;
      try {
        st = fs.lstatSync(abs);
      } catch {
        continue;
      }
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) visit(abs, depth + 1);
      else out.push(abs);
    }
  };
  visit(root, 0);
  return out;
}

/** Env files are usually gitignored, but a secret in NEXT_PUBLIC_* there still ships to browsers. */
function envFiles(root: string): string[] {
  return walkFiles(root, 4).filter((f) => isEnvFile(f));
}

export interface Discovered {
  sqlFiles: string[];
  otherFiles: string[];
}

export function discoverFiles(targets: string[], cwd: string): Discovered {
  const all = new Set<string>();
  for (const t of targets) {
    const abs = path.resolve(cwd, t);
    if (!fs.existsSync(abs)) continue;
    if (fs.statSync(abs).isFile()) {
      all.add(abs);
      continue;
    }
    const listed = gitFiles(abs) ?? walkFiles(abs);
    for (const f of listed) {
      if (toPosix(path.relative(abs, f)).split("/").some((seg) => SKIP_DIRS.has(seg))) continue;
      all.add(f);
    }
    for (const f of envFiles(abs)) all.add(f);
  }
  const sqlFiles: string[] = [];
  const otherFiles: string[] = [];
  for (const f of [...all].sort()) {
    let size = 0;
    try {
      size = fs.statSync(f).size;
    } catch {
      continue;
    }
    if (size > MAX_FILE_BYTES) continue;
    if (f.endsWith(".sql")) sqlFiles.push(f);
    else if (isEnvFile(f) || (isCodeFile(f) && !/\.min\.[cm]?js$/.test(f))) otherFiles.push(f);
  }
  return { sqlFiles, otherFiles };
}

export function isSupabaseProject(root: string): boolean {
  if (fs.existsSync(path.join(root, "supabase"))) return true;
  const pkg = path.join(root, "package.json");
  if (fs.existsSync(pkg)) {
    try {
      const json = JSON.parse(fs.readFileSync(pkg, "utf8"));
      const deps = { ...json.dependencies, ...json.devDependencies };
      return Object.keys(deps).some((d) => d.startsWith("@supabase/"));
    } catch {
      return false;
    }
  }
  return false;
}

/** Client-only source folders for Vite/CRA/Expo apps found under `root` (relative, posix). */
export function projectHints(root: string, cwd: string): ProjectHints {
  const clientSourceDirs: string[] = [];
  const candidates = [root, ...listDir(root).map((d) => path.join(root, d)), ...listDir(path.join(root, "apps")).map((d) => path.join(root, "apps", d))];
  for (const dir of candidates) {
    const pkgFile = path.join(dir, "package.json");
    if (!fs.existsSync(pkgFile)) continue;
    let deps: Record<string, string> = {};
    try {
      const json = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
      deps = { ...json.dependencies, ...json.devDependencies };
    } catch {
      continue;
    }
    const spa = "vite" in deps || "react-scripts" in deps || "expo" in deps;
    const ssr = "next" in deps || "@sveltejs/kit" in deps || "nuxt" in deps || "astro" in deps || "@remix-run/node" in deps;
    if (spa && !ssr) {
      const rel = toPosix(path.relative(cwd, path.join(dir, "src")));
      clientSourceDirs.push(rel === "" ? "src" : rel);
    }
  }
  return { clientSourceDirs };
}

export function isGitIgnored(absFile: string): boolean | undefined {
  const r = spawnSync("git", ["check-ignore", "-q", absFile], { cwd: path.dirname(absFile) });
  if (r.error) return undefined;
  if (r.status === 0) return true;
  if (r.status === 1) return false;
  return undefined;
}

export function sqlFilesForSupabaseRoot(root: string): string[] {
  const sb = path.join(root, "supabase");
  return sqlFilesUnder(sb).filter((f) => !toPosix(f).includes("/supabase/.temp/") && !toPosix(f).includes("/supabase/.branches/"));
}

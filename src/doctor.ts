import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

export interface DoctorResult {
  lines: string[];
  problems: number;
  untracked: string[];
  modified: string[];
}

interface DoctorOptions {
  untrackedAsNext?: boolean;
}

interface Item {
  level: "OK" | "WARN" | "FAIL";
  message: string;
}

function readJson(file: string): { value: any | undefined; malformed: boolean } {
  try {
    return { value: JSON.parse(fs.readFileSync(file, "utf8")), malformed: false };
  } catch {
    return { value: undefined, malformed: true };
  }
}

function collectCommands(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const v of value) collectCommands(v, out);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (k === "command" && typeof v === "string") out.push(v);
      else collectCommands(v, out);
    }
  }
  return out;
}

function inGitRepo(cwd: string): boolean {
  try {
    execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { cwd, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function tracked(cwd: string, rel: string): boolean {
  try {
    execFileSync("git", ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", rel], { cwd, stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}

function nodeTarget(command: string, cwd: string): string | undefined {
  const expanded = command
    .replace(/\$\{CLAUDE_PROJECT_DIR\}|\$CLAUDE_PROJECT_DIR/g, cwd)
    .replace(/\$\{CURSOR_PROJECT_DIR\}|\$CURSOR_PROJECT_DIR/g, cwd);
  const m = expanded.match(/(?:^|\s)node\s+(?:"([^"]+)"|'([^']+)'|([^\s]+))/);
  const target = m?.[1] ?? m?.[2] ?? m?.[3];
  if (!target) return undefined;
  return path.resolve(cwd, target);
}

function rel(cwd: string, file: string): string {
  return path.relative(cwd, file).split(path.sep).join("/");
}

function ignoresVendor(cwd: string): boolean {
  const file = path.join(cwd, ".gitignore");
  if (!fs.existsSync(file)) return false;
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .some((line) => /^\/?\.supabase-guardrails\/?$/.test(line));
}

function hookTarget(cwd: string, command: string): string | undefined {
  let target = nodeTarget(command, cwd);
  // Claude commands use "$CLAUDE_PROJECT_DIR"/path, which shell concatenation makes hard to parse as one word.
  if (command.includes(".supabase-guardrails/hook.cjs")) target = path.join(cwd, ".supabase-guardrails", "hook.cjs");
  if (command.includes(".supabase-guardrails/cli.cjs")) target = path.join(cwd, ".supabase-guardrails", "cli.cjs");
  return target;
}

function checkLauncherTarget(cwd: string, command: string): Item[] {
  const out: Item[] = [];
  if (/\bnpx\b/.test(command) && command.includes("supabase-guardrails")) {
    out.push({
      level: "FAIL",
      message: `hook command uses npx. It needs a version published to npm, and npx may be slow or unavailable in cloud agents. Fix: run init without --hook-command and commit .supabase-guardrails/.`,
    });
    return out;
  }
  const target = hookTarget(cwd, command);
  if (!target) {
    out.push({ level: "WARN", message: `could not verify custom hook command "${command}". Fix: make sure it works in a fresh clone without npm install.` });
    return out;
  }
  const targetRel = rel(cwd, target);
  if (!fs.existsSync(target)) {
    out.push({ level: "FAIL", message: `${targetRel || target} does not exist. Fix: run supabase-guardrails init and commit the generated hook files.` });
    return out;
  }

  const vendorDir = path.join(cwd, ".supabase-guardrails");
  const usesProjectLauncher = target === path.join(vendorDir, "hook.cjs") || target === path.join(vendorDir, "cli.cjs");
  if (usesProjectLauncher) {
    for (const name of ["cli.cjs", "libpg-query.wasm"]) {
      if (!fs.existsSync(path.join(vendorDir, name))) {
        out.push({
          level: "FAIL",
          message: `.supabase-guardrails/${name} is missing in a fresh clone. Fix: run supabase-guardrails init without --no-vendor and commit .supabase-guardrails/. If this project intentionally uses --no-vendor, npm install must run before agents start.`,
        });
      }
    }
  } else if (targetRel.includes("node_modules/")) {
    out.push({
      level: "FAIL",
      message: `${targetRel} is inside node_modules, which is absent in a fresh clone. Fix: run supabase-guardrails init without --no-vendor and commit .supabase-guardrails/.`,
    });
  }
  return out;
}

export function inspectProject(cwd: string, options: DoctorOptions = {}): DoctorResult {
  const items: Item[] = [];
  const untracked: string[] = [];
  const modified: string[] = [];
  const major = Number(process.versions.node.split(".")[0]);
  if (major >= 18) items.push({ level: "OK", message: `Node.js ${process.versions.node} satisfies the required >=18.` });
  else items.push({ level: "FAIL", message: `Node.js ${process.versions.node} is too old. Fix: use Node.js 18 or newer.` });

  const codex = path.join(cwd, ".codex", "hooks.json");
  const configs = [codex, path.join(cwd, ".cursor", "hooks.json"), path.join(cwd, ".claude", "settings.json")];
  const existing = configs.filter((file) => fs.existsSync(file));
  const commands: string[] = [];
  for (const file of existing) {
    const parsed = readJson(file);
    if (parsed.malformed) {
      items.push({ level: "FAIL", message: `${rel(cwd, file)} is not valid JSON. Fix: correct the file, then run supabase-guardrails doctor again.` });
    }
    const ours = collectCommands(parsed.value ?? {}).filter((command) => command.includes("supabase-guardrails") || command.includes(".supabase-guardrails"));
    if (file === codex && ours.length) {
      items.push({ level: "WARN", message: "Codex skips hooks until you trust the project and review and trust the hook in /hooks. Doctor cannot verify trust." });
    }
    commands.push(...ours);
  }
  if (existing.length === 0) {
    items.push({ level: "FAIL", message: "no hook settings file was found. Fix: run supabase-guardrails init and commit .cursor/hooks.json, .claude/settings.json or .codex/hooks.json." });
  } else if (commands.length === 0) {
    items.push({ level: "FAIL", message: "the existing hook settings have no supabase-guardrails hook command. Fix: run supabase-guardrails init." });
  } else {
    items.push({ level: "OK", message: `found ${commands.length} supabase-guardrails hook command${commands.length === 1 ? "" : "s"}.` });
  }

  const directTargets: string[] = [];
  for (const command of [...new Set(commands)]) {
    items.push(...checkLauncherTarget(cwd, command));
    const target = hookTarget(cwd, command);
    if (!target || !fs.existsSync(target)) continue;
    const targetRel = rel(cwd, target);
    const insideProject = targetRel !== ".." && !targetRel.startsWith("../") && !path.isAbsolute(targetRel);
    if (insideProject && !targetRel.includes("node_modules/")) directTargets.push(targetRel);
  }

  const git = inGitRepo(cwd);
  if (!git) {
    items.push({ level: "FAIL", message: "this folder is not a git repository. Fix: commit the hook settings and .supabase-guardrails/ so cloud agents receive them." });
  } else {
    const mustTrack = existing.map((file) => rel(cwd, file));
    mustTrack.push(...directTargets);
    const vendorDir = path.join(cwd, ".supabase-guardrails");
    if (fs.existsSync(vendorDir)) {
      for (const name of ["hook.cjs", "cli.cjs", "libpg-query.wasm", "version.json"]) {
        const file = path.join(vendorDir, name);
        if (fs.existsSync(file)) mustTrack.push(rel(cwd, file));
      }
    }
    const files = [...new Set(mustTrack)];
    if (options.untrackedAsNext && files.length) {
      // Include both staged settings and working-tree updates made by re-running init.
      for (const flags of [[], ["--cached"]]) {
        const args = ["--literal-pathspecs", "diff", ...flags, "--relative", "--no-renames", "--name-only", "-z", "--", ...files];
        const changed = new Set(execFileSync("git", args, { cwd, encoding: "utf8" }).split("\0"));
        modified.push(...files.filter((file) => changed.has(file)));
      }
    }
    for (const file of files) {
      if (tracked(cwd, file)) items.push({ level: "OK", message: `${file} is tracked by git.` });
      else if (options.untrackedAsNext) untracked.push(file);
      else items.push({ level: "FAIL", message: `${file} is not tracked by git. Fix: git add ${file} and commit it.` });
    }
  }

  if (ignoresVendor(cwd)) {
    items.push({ level: "FAIL", message: ".gitignore ignores .supabase-guardrails/. Fix: remove that ignore rule, or add a negation for the files, then commit them." });
  }

  const unique = items.filter((item, index) => items.findIndex((other) => other.level === item.level && other.message === item.message) === index);
  const problems = unique.filter((item) => item.level === "FAIL").length;
  const lines = unique.map((item) => `${item.level} ${item.message}`);
  lines.push(problems === 0 ? "doctor: no problems found." : `doctor: ${problems} problem${problems === 1 ? "" : "s"} found.`);
  return { lines, problems, untracked, modified };
}

function shellQuote(file: string): string {
  return /^[A-Za-z0-9_./-]+$/.test(file) ? file : `'${file.replace(/'/g, `'\\''`)}'`;
}

export function runDoctor(cwd: string, options: DoctorOptions = {}): number {
  const result = inspectProject(cwd, options);
  const summary = result.lines[result.lines.length - 1];
  for (const line of result.lines.slice(0, -1)) console.log(line);
  const pending = new Set([...result.untracked, ...result.modified]);
  if (pending.size > 0) {
    const paths = [...pending].sort().map(shellQuote).join(" ");
    console.log(`Next: commit these files so hooks work in a fresh clone: git --literal-pathspecs add -- ${paths} && git --literal-pathspecs commit -m "Add database guardrails" -- ${paths}`);
  }
  if (summary) console.log(summary);
  return result.problems === 0 ? 0 : 1;
}

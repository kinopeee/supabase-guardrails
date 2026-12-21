import * as fs from "node:fs";
import * as path from "node:path";
import { checkTargets, failing } from "./check";
import { loadConfig } from "./config";
import { runDoctor } from "./doctor";
import { runHook } from "./hooks";
import { runInit } from "./init";
import { formatGithub, formatJson, formatMarkdownSummary, formatText, ruleDocs } from "./report";
import { RULES } from "./rules/catalog";
import { SEVERITY_RANK, type Severity } from "./types";
import { VERSION } from "./version";

const HELP = `supabase-guardrails ${VERSION}
Database-safety checks for Supabase/Postgres apps built with AI agents.

Usage:
  supabase-guardrails check [paths...]   Check migrations, SQL, env files and app code (default: .)
      --format text|json|github           Output format (github = PR annotations + job summary)
      --fail-on high|medium|low           Exit 1 when findings at/above this severity remain (default: high)
      --min-severity high|medium|low      Hide findings below this severity in text output
      --no-baseline                       Report findings that are in the baseline too
  supabase-guardrails baseline [paths...] Record current findings so only new ones are reported
  supabase-guardrails init [--cursor] [--claude] [--codex] [--rules] [--ci] [--no-vendor]
                                          Add agent hooks, agent rules and a CI workflow to this project
                                          (default: vendor the checker in .supabase-guardrails)
  supabase-guardrails doctor               Check that hooks work in a fresh clone
  supabase-guardrails explain <rule>      Explain a rule for beginners
  supabase-guardrails rules               List all rules
  supabase-guardrails hook [cursor|claude|codex] [--log file]
                                          Run as an agent hook (reads the hook JSON on stdin)

Inline ignore (needs a reason):  -- guardrails-ignore drop_table: replaced by orders_v2, data migrated
Docs: https://github.com/kinopeee/supabase-guardrails#readme`;

interface Args {
  _: string[];
  flags: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): Args {
  const out: Args = { _: [], flags: {} };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) out.flags[k] = v;
      else if (["format", "fail-on", "min-severity", "log", "hook-command"].includes(k) && argv[i + 1] && !argv[i + 1].startsWith("--")) {
        out.flags[k] = argv[++i];
      } else out.flags[k] = true;
    } else if (a === "-h") out.flags.help = true;
    else out._.push(a);
  }
  return out;
}

function severityFlag(v: unknown, fallback: Severity): Severity {
  if (typeof v === "string" && v in SEVERITY_RANK) return v as Severity;
  if (v !== undefined && v !== true) throw new Error(`Invalid severity "${v}". Use high, medium or low.`);
  return fallback;
}

function readStdin(timeoutMs: number): Promise<string> {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve("");
    let data = "";
    const timer = setTimeout(() => resolve(data), timeoutMs);
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => {
      clearTimeout(timer);
      resolve(data);
    });
    process.stdin.on("error", () => resolve(data));
  });
}

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv);
  const [command, ...rest] = args._;
  const cwd = process.cwd();

  if (args.flags.version) {
    console.log(VERSION);
    return 0;
  }
  if (!command || args.flags.help || command === "help") {
    console.log(HELP);
    return command || args.flags.help ? 0 : 0;
  }

  switch (command) {
    case "check": {
      const config = loadConfig(cwd);
      const failOn = severityFlag(args.flags["fail-on"], config.failOn);
      const format = (args.flags.format as string) ?? "text";
      const result = await checkTargets(rest, cwd, { config, useBaseline: !args.flags["no-baseline"] });
      if (format === "json") console.log(formatJson(result.findings, { failOn, filesChecked: result.filesChecked }));
      else if (format === "github") {
        const workspace = process.env.GITHUB_WORKSPACE;
        const rel = workspace ? path.relative(workspace, cwd).split(path.sep).join("/") : "";
        const annotations = formatGithub(result.findings, rel.startsWith("..") ? "" : rel);
        if (annotations) console.log(annotations);
        console.log(formatText(result.findings, { failOn, filesChecked: result.filesChecked, minSeverity: "medium" }));
        if (process.env.GITHUB_STEP_SUMMARY) {
          fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${formatMarkdownSummary(result.findings, failOn)}\n`);
        }
      } else {
        const min = severityFlag(args.flags["min-severity"], "low");
        console.log(formatText(result.findings, { failOn, filesChecked: result.filesChecked, minSeverity: min }));
        if (result.filesChecked === 0) {
          console.log("No SQL, env or app code files found. Run this in your project folder, or pass a path.");
        }
      }
      return failing(result.findings, failOn).length > 0 ? 1 : 0;
    }
    case "baseline": {
      const config = loadConfig(cwd);
      const result = await checkTargets(rest, cwd, { config, useBaseline: false });
      const entries = result.findings
        .filter((f) => !f.ignored)
        .map((f) => ({ ruleId: f.ruleId, severity: f.severity, file: f.file, line: f.line, fingerprint: f.fingerprint, message: f.message }));
      const file = path.resolve(config.dir, config.baseline);
      fs.writeFileSync(file, `${JSON.stringify({ version: 1, tool: "supabase-guardrails", createdAt: new Date().toISOString(), findings: entries }, null, 2)}\n`);
      console.log(`Saved ${entries.length} existing finding${entries.length === 1 ? "" : "s"} to ${path.relative(cwd, file) || file}.`);
      console.log("From now on `check`, the hooks and CI only report new problems. Commit this file, and fix baselined findings over time.");
      return 0;
    }
    case "hook": {
      const input = await readStdin(5000);
      const logFile = (args.flags.log as string) || process.env.SUPABASE_GUARDRAILS_LOG || undefined;
      const result = await runHook(input, { hint: rest[0], logFile });
      if (result.stdout) process.stdout.write(`${result.stdout}\n`);
      return result.exitCode;
    }
    case "init":
      return runInit(cwd, args.flags);
    case "doctor":
      return runDoctor(cwd);
    case "explain": {
      const doc = rest[0] ? ruleDocs(rest[0]) : undefined;
      if (!doc) {
        console.error(rest[0] ? `Unknown rule "${rest[0]}". Run: supabase-guardrails rules` : "Usage: supabase-guardrails explain <rule>");
        return 2;
      }
      console.log(doc);
      return 0;
    }
    case "rules": {
      for (const r of RULES) console.log(`${r.id.padEnd(32)} ${r.severity.padEnd(7)} ${r.title}${r.splinter ? `  [splinter ${r.splinter}]` : ""}`);
      return 0;
    }
    default:
      console.error(`Unknown command "${command}".\n\n${HELP}`);
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    console.error(`supabase-guardrails: ${err?.stack ?? err}`);
    process.exitCode = 2;
  },
);

#!/usr/bin/env node
// Runs the checker over every example project with migrations in the official
// supabase/supabase repository (pinned commit) and prints a findings table.
// Usage: npm run build && npm run measure [-- --json]
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const SHA = "028d329417b23f3351401cc263fc26bc618e56ed";
const REPO = "https://github.com/supabase/supabase";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const cache = path.join(root, "bench", "real-world", "cache");
const cli = path.join(root, "dist", "cli.cjs");
const git = (args, cwd = cache) => execFileSync("git", args, { cwd, stdio: ["ignore", "pipe", "inherit"] }).toString().trim();

if (!fs.existsSync(path.join(cache, ".git"))) {
  fs.mkdirSync(cache, { recursive: true });
  git(["init", "-q"]);
  git(["remote", "add", "origin", REPO]);
  git(["sparse-checkout", "set", "--no-cone", "/examples/**/supabase/migrations/*.sql", "/examples/**/supabase/config.toml", "/examples/**/supabase/seed.sql"]);
}
let head = "";
try {
  head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: cache, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
} catch {
  // Fresh clone without a checkout yet.
}
if (head !== SHA) {
  console.error(`Fetching supabase/supabase@${SHA.slice(0, 10)} (examples only)...`);
  git(["fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", SHA]);
  git(["checkout", "-q", "FETCH_HEAD"]);
}

const projects = [];
(function find(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name === ".git" || e.name === "node_modules") continue;
    const abs = path.join(dir, e.name);
    if (e.name === "supabase" && fs.existsSync(path.join(abs, "migrations"))) projects.push(dir);
    else find(abs);
  }
})(path.join(cache, "examples"));
projects.sort();

const rows = [];
let sqlFiles = 0;
let statements = 0;
const started = performance.now();
for (const dir of projects) {
  let stdout;
  try {
    stdout = execFileSync(process.execPath, [cli, "check", "supabase", "--format", "json"], { cwd: dir }).toString();
  } catch (err) {
    stdout = err.stdout.toString();
  }
  const result = JSON.parse(stdout);
  const migrations = fs.readdirSync(path.join(dir, "supabase", "migrations")).filter((f) => f.endsWith(".sql"));
  sqlFiles += migrations.length;
  for (const f of migrations) statements += (fs.readFileSync(path.join(dir, "supabase", "migrations", f), "utf8").match(/;/g) ?? []).length;
  rows.push({ project: path.relative(cache, dir), findings: result.findings.map((f) => ({ severity: f.severity, ruleId: f.ruleId, at: `${f.file}:${f.line}`, message: f.message })) });
}
const ms = Math.round(performance.now() - started);

if (process.argv.includes("--json")) {
  console.log(JSON.stringify({ sha: SHA, projects: rows }, null, 2));
} else {
  const count = (sev) => rows.reduce((n, r) => n + r.findings.filter((f) => f.severity === sev).length, 0);
  console.log(`supabase/supabase@${SHA.slice(0, 10)}: ${projects.length} example projects, ${sqlFiles} migration files (~${statements} statements), ${ms} ms\n`);
  for (const r of rows) {
    console.log(r.project);
    if (r.findings.length === 0) console.log("  (no findings)");
    for (const f of r.findings) console.log(`  ${f.severity.toUpperCase().padEnd(6)} ${f.ruleId.padEnd(30)} ${f.at}`);
  }
  console.log(`\nTotal: ${count("high")} high, ${count("medium")} medium, ${count("low")} low`);
}

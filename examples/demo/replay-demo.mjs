#!/usr/bin/env node
// Replays the hook payloads that Cursor sent during a real agent session (see docs/verification.md)
// through the bundled CLI, so you can watch the blocked -> fixed -> allowed sequence without Cursor.
// Usage: npm run build && npm run demo
import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..", "..");
const cli = path.join(repo, "dist", "cli.cjs");
const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), "guardrails-demo-"));
const payloadDir = path.join(here, "payloads");

const steps = {
  "01-ai-writes-migration-without-rls.json": "The agent writes a migration: posts has no RLS, and anyone signed in may edit any comment.",
  "02-ai-retries-with-the-fix.json": "The agent applies the fix from the hook message and retries.",
  "03-ai-resets-remote-database.json": "The agent tries to reset the hosted database.",
  "04-ai-deletes-all-rows-with-psql.json": "The agent runs DELETE without WHERE through psql.",
  "05-ai-disables-rls-via-shell-heredoc.json": "The agent tries to 'fix' an empty feed by disabling RLS in a migration written from the shell.",
};

const bold = (s) => (process.stdout.isTTY ? `\x1b[1m${s}\x1b[0m` : s);
const color = (d) => (process.stdout.isTTY ? { deny: "\x1b[31m", allow: "\x1b[32m", ask: "\x1b[33m" }[d] ?? "" : "");
const reset = process.stdout.isTTY ? "\x1b[0m" : "";

for (const [file, story] of Object.entries(steps)) {
  const input = fs.readFileSync(path.join(payloadDir, file), "utf8").replaceAll("__REPO__", repo);
  const started = performance.now();
  const r = spawnSync(process.execPath, [cli, "hook", "cursor"], {
    input,
    encoding: "utf8",
    cwd: repo,
    env: { ...process.env, SUPABASE_GUARDRAILS_STATE_DIR: stateDir },
  });
  const ms = Math.round(performance.now() - started);
  const out = JSON.parse(r.stdout || "{}");
  const payload = JSON.parse(input);
  const what = payload.tool_input?.file_path
    ? path.relative(repo, payload.tool_input.file_path)
    : (payload.tool_input?.command ?? payload.command ?? "").split("\n")[0].replace(`cd ${repo}/`, "cd ");

  console.log(bold(`\n=== ${file.replace(".json", "")}`));
  console.log(story);
  console.log(`${payload.hook_event_name} ${payload.tool_name ?? ""}: ${what}`);
  console.log(`${color(out.permission)}=> ${String(out.permission).toUpperCase()}${reset} (${ms} ms)`);
  if (out.agent_message) console.log(`\nWhat the agent is told:\n${out.agent_message.replace(/^/gm, "  | ")}`);
}

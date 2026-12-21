#!/usr/bin/env node
// Small project-local launcher. It must stay dependency-free because it also runs before npm install.
const fs = require("node:fs");
const path = require("node:path");

const vendorDir = __dirname;
const projectRoot = path.dirname(vendorDir);
const hookIndex = process.argv.indexOf("hook");
const dialect = hookIndex >= 0 ? process.argv[hookIndex + 1] : process.argv[2];
const extraArgs = hookIndex >= 0 ? process.argv.slice(hookIndex + 2) : process.argv.slice(3);

const candidates = [
  path.join(vendorDir, "cli.cjs"),
  path.join(projectRoot, "node_modules", "supabase-guardrails", "dist", "cli.cjs"),
];

function wasmFor(cli) {
  return path.join(path.dirname(cli), "libpg-query.wasm");
}

function missingMessage(cli) {
  const rel = path.relative(projectRoot, cli).split(path.sep).join("/");
  return `supabase-guardrails is not running. Reason: ${rel} or libpg-query.wasm is missing. Fix: run supabase-guardrails init and commit .supabase-guardrails/, or run npm install if this project uses the node_modules install. The write or command was allowed.`;
}

function reply(input, message) {
  let event = "";
  try {
    event = JSON.parse(input || "{}").hook_event_name || "";
  } catch {}
  const isCursorPost = event === "postToolUse";
  const isClaudePost = event === "PostToolUse" || event === "PostToolUseFailure";
  let out;
  if (dialect === "cursor") {
    out = isCursorPost
      ? { additional_context: message }
      : { permission: "allow", user_message: message, agent_message: message };
  } else {
    const hookEventName = isClaudePost ? event : "PreToolUse";
    out = isClaudePost
      ? {
          systemMessage: message,
          hookSpecificOutput: { hookEventName, additionalContext: message },
        }
      : {
          systemMessage: message,
          hookSpecificOutput: {
            hookEventName,
            permissionDecision: "allow",
            permissionDecisionReason: message,
          },
        };
  }
  process.stdout.write(`${JSON.stringify(out)}\n`);
}

const cli = candidates.find((candidate) => fs.existsSync(candidate) && fs.existsSync(wasmFor(candidate)));
if (cli) {
  process.argv = [process.execPath, cli, "hook", dialect, ...extraArgs];
  require(cli);
} else {
  const missing = candidates[0];
  const message = missingMessage(missing);
  process.stderr.write(`${message}\n`);
  let input = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => {
    input += chunk;
  });
  process.stdin.on("end", () => reply(input, message));
  process.stdin.on("error", () => reply(input, message));
  if (process.stdin.isTTY) reply("", message);
}

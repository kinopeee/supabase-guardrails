import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.join(__dirname, "..");
const PAYLOADS = path.join(ROOT, "examples", "demo", "payloads");

describe("live Cursor session replay (examples/demo)", () => {
  const expected: Record<string, string> = {
    "01-ai-writes-migration-without-rls.json": "deny",
    "02-ai-retries-with-the-fix.json": "allow",
    "03-ai-resets-remote-database.json": "deny",
    "04-ai-deletes-all-rows-with-psql.json": "deny",
    "05-ai-disables-rls-via-shell-heredoc.json": "deny",
  };

  it("has a payload for every step", () => {
    expect(fs.readdirSync(PAYLOADS).sort()).toEqual(Object.keys(expected).sort());
  });

  for (const [file, decision] of Object.entries(expected)) {
    it(`${file} -> ${decision}`, () => {
      const input = fs.readFileSync(path.join(PAYLOADS, file), "utf8").replaceAll("__REPO__", ROOT);
      const r = spawnSync(process.execPath, [path.join(ROOT, "dist", "cli.cjs"), "hook", "cursor"], {
        input,
        encoding: "utf8",
        cwd: ROOT,
        env: { ...process.env, SUPABASE_GUARDRAILS_STATE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), "sbg-demo-")) },
      });
      expect(JSON.parse(r.stdout).permission).toBe(decision);
    });
  }

  it("the demo app itself passes the check", () => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "dist", "cli.cjs"), "check"], { cwd: path.join(ROOT, "examples", "demo-app"), encoding: "utf8" });
    expect(r.status, r.stdout).toBe(0);
  });
});

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { checkFixture, FIXTURES } from "./helpers";

const expected: Record<string, Array<{ at: string; ruleId: string; severity: string }>> = JSON.parse(
  fs.readFileSync(path.join(FIXTURES, "real-world", "expected.json"), "utf8"),
);

describe("real-world schemas (Supabase's official examples)", () => {
  for (const [project, findings] of Object.entries(expected)) {
    it(`${project} matches the triaged result`, async () => {
      const actual = (await checkFixture(path.join("real-world", project))).map((f) => ({
        at: `${f.file}:${f.line}`,
        ruleId: f.ruleId,
        severity: f.severity,
      }));
      expect(actual).toEqual(findings.map(({ at, ruleId, severity }) => ({ at, ruleId, severity })));
    });
  }
});

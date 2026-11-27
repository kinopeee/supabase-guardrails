import * as fs from "node:fs";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { defaultConfig } from "../src/config";
import { RULES } from "../src/rules/catalog";
import { renderRulesDoc } from "../src/rules/doc";
import { RULE_EXAMPLES, type RuleExample } from "../src/rules/examples";
import { scanSecrets } from "../src/secrets/scan";
import { analyzeCommand } from "../src/shell";
import { analyzeSql } from "../src/sql/analyzer";
import { initParser } from "../src/sql/parser";
import { FIXTURES } from "./helpers";

const DOC = path.join(__dirname, "..", "docs", "rules.md");

beforeAll(() => initParser());

async function rulesReported(ex: RuleExample, text: string): Promise<string[]> {
  switch (ex.kind) {
    case "sql":
      return analyzeSql([{ path: "supabase/migrations/20240101000000_example.sql", content: text, kind: "migration" }], {
        supabase: true,
        exposedSchemas: ["public"],
      }).map((f) => f.ruleId);
    case "env":
      return scanSecrets(ex.file, text, { clientSourceDirs: [] }, () => ex.gitignored).map((f) => f.ruleId);
    case "code":
      return scanSecrets(ex.file, text, { clientSourceDirs: [] }).map((f) => f.ruleId);
    case "shell": {
      const dir = path.join(FIXTURES, ex.fixture);
      return (await analyzeCommand(text, dir, defaultConfig(dir))).findings.map((f) => f.ruleId);
    }
    default: {
      const unreachable: never = ex;
      return unreachable;
    }
  }
}

describe("docs/rules.md", () => {
  it("has an example for every rule", () => {
    expect(Object.keys(RULE_EXAMPLES).sort()).toEqual(RULES.map((r) => r.id).sort());
  });

  for (const [id, ex] of Object.entries(RULE_EXAMPLES)) {
    it(`${id}: the bad example is reported and the good one is not`, async () => {
      expect(await rulesReported(ex, ex.bad)).toContain(id);
      expect(await rulesReported(ex, ex.good)).not.toContain(id);
    });
  }

  it("is up to date (run `npm run docs` to regenerate)", () => {
    const rendered = renderRulesDoc();
    if (process.env.UPDATE_DOCS) fs.writeFileSync(DOC, rendered);
    expect(fs.readFileSync(DOC, "utf8")).toBe(rendered);
  });
});

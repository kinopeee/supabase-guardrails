import * as fs from "node:fs";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { analyzeSql } from "../src/sql/analyzer";
import { initParser } from "../src/sql/parser";
import { FIXTURES } from "./helpers";

const ROOT = path.join(FIXTURES, "lesson7");
const INPUTS = path.join(ROOT, "inputs");

interface ExpectedEntry {
  triage: string;
  findings: Array<{ line: number; severity: string }>;
}

const expected: Record<string, ExpectedEntry> = JSON.parse(fs.readFileSync(path.join(ROOT, "expected.json"), "utf8"));

beforeAll(() => initParser());

function dynamicFindings(rel: string): Array<{ line: number; severity: string; message: string }> {
  const file = path.join(INPUTS, rel);
  const all = analyzeSql([{ path: rel, content: fs.readFileSync(file, "utf8"), kind: "migration" }], {
    supabase: true,
    exposedSchemas: ["public"],
  });
  expect(all.filter((f) => f.ruleId === "sql_parse_error"), `${rel} should parse cleanly`).toEqual([]);
  return all.filter((f) => f.ruleId === "dynamic_sql_injection").map((f) => ({ line: f.line, severity: f.severity, message: f.message }));
}

describe("lesson7 regression fixtures from database-gotchas", () => {
  it("reports the shared executor and all five vulnerable search functions in legacy-functions.sql", () => {
    const findings = dynamicFindings("template/legacy-functions.sql");
    expect(findings.map((f) => `${f.line}:${f.severity}`)).toEqual([
      "40:high",
      "69:medium",
      "98:medium",
      "124:medium",
      "152:medium",
      "181:medium",
    ]);
    expect(findings[0].message).toContain("public.run_search");
    for (const name of ["search_customers", "search_products", "list_orders", "list_invoices", "lookup_inventory"]) {
      expect(findings.some((f) => f.message.includes(`public.${name}`)), name).toBe(true);
    }
  });

  it("reports no findings in safe-functions.sql", () => {
    expect(dynamicFindings("template/safe-functions.sql")).toEqual([]);
  });

  for (const [rel, entry] of Object.entries(expected)) {
    it(`${rel} matches the triaged result`, () => {
      const actual = dynamicFindings(rel).map(({ line, severity }) => ({ line, severity }));
      expect(actual).toEqual(entry.findings);
    });
  }
});

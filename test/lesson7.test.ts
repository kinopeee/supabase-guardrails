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
  files?: string[];
  findings: Array<{ file?: string; line: number; severity: string }>;
}

const expected: Record<string, ExpectedEntry> = JSON.parse(fs.readFileSync(path.join(ROOT, "expected.json"), "utf8"));

beforeAll(() => initParser());

function dynamicFindingsForFiles(rels: string[]): Array<{ file: string; line: number; severity: string; message: string; fix?: string }> {
  const inputs = rels.map((rel) => ({ path: rel, content: fs.readFileSync(path.join(INPUTS, rel), "utf8"), kind: "migration" as const }));
  const all = analyzeSql(inputs, {
    supabase: true,
    exposedSchemas: ["public"],
  });
  expect(all.filter((f) => f.ruleId === "sql_parse_error"), `${rels.join(", ")} should parse cleanly`).toEqual([]);
  return all.filter((f) => f.ruleId === "dynamic_sql_injection").map((f) => ({ file: f.file, line: f.line, severity: f.severity, message: f.message, fix: f.fix }));
}

function dynamicFindings(rel: string): Array<{ file: string; line: number; severity: string; message: string; fix?: string }> {
  return dynamicFindingsForFiles([rel]);
}

describe("lesson7 regression fixtures from database-gotchas", () => {
  it("reports the shared executor and all five vulnerable search functions in legacy-functions.sql", () => {
    const findings = dynamicFindings("template/legacy-functions.sql");
    expect(findings.map((f) => `${f.line}:${f.severity}`)).toEqual([
      "40:high",
      "69:high",
      "98:high",
      "124:high",
      "152:high",
      "181:high",
    ]);
    expect(findings[0].message).toContain("public.run_search");
    for (const name of ["search_customers", "search_products", "list_orders", "list_invoices", "lookup_inventory"]) {
      expect(findings.some((f) => f.message.includes(`public.${name}`)), name).toBe(true);
    }
    const search = findings.find((f) => f.line === 69);
    expect(search?.fix).toContain("'%' || $1 || '%'");
    expect(search?.fix).not.toContain("%I");
    expect(search?.fix).not.toContain("case p_keyword");
    const invoices = findings.find((f) => f.line === 152);
    expect(invoices?.fix).toContain("case p_sort");
    expect(invoices?.fix).not.toContain("using p_sort;");
    expect(invoices?.fix).not.toContain("format('select row_to_json(t) from (select * from %I) t', p_sort)");
  });

  it("reports no findings in safe-functions.sql", () => {
    expect(dynamicFindings("template/safe-functions.sql")).toEqual([]);
  });


  it("drops replaced legacy overloads before reporting layered migrations", () => {
    const entry = expected["layered/legacy-plus-L1"];
    const findings = dynamicFindingsForFiles(entry.files ?? []);
    expect(findings.map(({ file, line, severity }) => ({ file, line, severity }))).toEqual(entry.findings);
    for (const name of ["run_search", "list_invoices", "lookup_inventory"]) {
      expect(findings.some((f) => f.message.includes(`public.${name}`)), name).toBe(true);
    }
    for (const name of ["search_products", "list_orders"]) {
      expect(findings.some((f) => f.message.includes(`public.${name}`)), name).toBe(false);
    }
  });

  for (const [rel, entry] of Object.entries(expected)) {
    if (entry.files) continue;
    it(`${rel} matches the triaged result`, () => {
      const actual = dynamicFindings(rel).map(({ line, severity }) => ({ line, severity }));
      expect(actual).toEqual(entry.findings);
    });
  }
});

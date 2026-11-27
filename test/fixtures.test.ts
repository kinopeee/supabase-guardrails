import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { activeFindings } from "../src/check";
import { RULES } from "../src/rules/catalog";
import { checkFixture, FIXTURES, key, readExpectations } from "./helpers";

describe("bad fixture project", () => {
  it("reports exactly the marked violations (no misses, no extras)", async () => {
    const findings = activeFindings(await checkFixture("bad"));
    const expected = readExpectations(path.join(FIXTURES, "bad"));
    expect(expected.length).toBeGreaterThan(25);

    const actualKeys = findings.map(key).sort();
    const expectedKeys = expected.map(key).sort();
    expect(actualKeys).toEqual(expectedKeys);

    for (const e of expected) {
      if (!e.severity) continue;
      const f = findings.find((x) => key(x) === key(e));
      expect(f?.severity, key(e)).toBe(e.severity);
    }
  });

  it("covers every SQL and secrets rule at least once", async () => {
    const findings = await checkFixture("bad");
    const seen = new Set(findings.map((f) => f.ruleId));
    const fileRules = RULES.filter((r) => !["commands", "parser"].includes(r.category)).map((r) => r.id);
    // These two need special setups and have dedicated unit tests.
    const covered = fileRules.filter((id) => !["rls_enabled_no_policy", "env_file_not_gitignored"].includes(id));
    for (const id of covered) expect(seen.has(id), id).toBe(true);
  });

  it("honors an ignore comment with a reason and rejects one without", async () => {
    const findings = await checkFixture("bad");
    const ignored = findings.filter((f) => f.ignored);
    expect(ignored).toHaveLength(1);
    expect(ignored[0].ruleId).toBe("drop_table");
    expect(ignored[0].ignored?.reason).toMatch(/orders_v2/);
    const unaccepted = findings.find((f) => f.ruleId === "truncate" && f.ignoreProblem);
    expect(unaccepted?.ignoreProblem).toMatch(/no reason/);
  });

  it("gives every finding a why and a fix", async () => {
    for (const f of await checkFixture("bad")) {
      expect(f.why.length, key(f)).toBeGreaterThan(20);
      expect(f.fix.length, key(f)).toBeGreaterThan(10);
    }
  });

  it("puts copy-pasteable SQL with the real table and owner column in RLS fixes", async () => {
    const findings = await checkFixture("bad");
    const todos = findings.find((f) => f.ruleId === "rls_disabled_in_public" && f.message.includes("public.todos"));
    expect(todos?.fix).toContain("alter table public.todos enable row level security;");
    expect(todos?.fix).toContain("(select auth.uid()) = user_id");
  });
});

describe("good fixture project", () => {
  it("has no high or medium findings, only the marked informational ones", async () => {
    const findings = activeFindings(await checkFixture("good"));
    const expected = readExpectations(path.join(FIXTURES, "good"));
    expect(findings.map(key).sort()).toEqual(expected.map(key).sort());
    expect(findings.filter((f) => f.severity !== "low")).toEqual([]);
  });
});

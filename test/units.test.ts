import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { checkTargets, parseIgnoreDirectives } from "../src/check";
import { defaultConfig, globToRegExp } from "../src/config";
import { decodeJwt, scanSecrets } from "../src/secrets/scan";
import { extractSql } from "../src/shell";
import { analyzeSql } from "../src/sql/analyzer";
import { initParser, parseSql } from "../src/sql/parser";

const SERVICE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZpeHR1cmVwcm9qZWN0cmVmMDAwIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwfQ.FAKEsignatureFORtestsONLYnotAREALkey0000000";
const ANON_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZpeHR1cmVwcm9qZWN0cmVmMDAwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MjAwMDAwMDAwMH0.FAKEsignatureFORtestsONLYnotAREALkey0000000";
const LOCAL_SERVICE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const NO_HINTS = { clientSourceDirs: [] };

function sql(text: string, opts: { supabase?: boolean; kind?: "migration" | "seed" | "adhoc" } = {}) {
  return analyzeSql([{ path: "m.sql", content: text, kind: opts.kind ?? "migration" }], {
    supabase: opts.supabase ?? true,
    exposedSchemas: ["public"],
  });
}

beforeAll(() => initParser());

describe("parser", () => {
  it("reports 1-based line numbers even after multi-byte characters", () => {
    const parsed = parseSql("-- 日本語のコメント 🚀\ncreate table a (id int);\n\n-- ñ\ndrop table a;\n");
    expect(parsed.statements.map((s) => [s.type, s.startLine])).toEqual([
      ["CreateStmt", 2],
      ["DropStmt", 5],
    ]);
  });

  it("keeps analyzing the other statements when one has a syntax error", () => {
    const parsed = parseSql("create table a (id int);\ncreate tabel oops;\ndrop table b;\n");
    expect(parsed.errors).toHaveLength(1);
    expect(parsed.errors[0].line).toBe(2);
    expect(parsed.statements.map((s) => s.type)).toEqual(["CreateStmt", "DropStmt"]);
  });

  it("treats empty and comment-only files as having no statements", () => {
    expect(parseSql("")).toEqual({ statements: [], errors: [] });
    expect(parseSql("-- seed data goes here\n/* later */\n")).toEqual({ statements: [], errors: [] });
  });

  it("does not split dollar-quoted function bodies", () => {
    const parsed = parseSql("create function f() returns void language plpgsql as $$ begin delete from t; end; $$;\n");
    expect(parsed.statements).toHaveLength(1);
  });
});

describe("SQL rules", () => {
  it("does not flag DELETE inside a function body as a migration delete", () => {
    expect(sql("create function public.purge() returns void language sql set search_path = '' as $$ delete from public.t $$;")).toEqual([]);
  });

  it("flags a public table without RLS only in Supabase projects", () => {
    expect(sql("create table public.t (id int);").map((f) => f.ruleId)).toEqual(["rls_disabled_in_public"]);
    expect(sql("create table public.t (id int);", { supabase: false })).toEqual([]);
  });

  it("downgrades exposure findings to low when the Data API is disabled", () => {
    const f = analyzeSql([{ path: "m.sql", content: "create table public.t (id int);", kind: "migration" }], {
      supabase: true,
      exposedSchemas: ["public"],
      apiDisabled: true,
    });
    expect(f.map((x) => [x.ruleId, x.severity])).toEqual([["rls_disabled_in_public", "low"]]);
    expect(f[0].message).toMatch(/Data API is disabled/);
  });

  it("reports RLS enabled with no policies as low (deny-all is safe)", () => {
    const f = sql("create table public.t (id int);\nalter table public.t enable row level security;");
    expect(f.map((x) => [x.ruleId, x.severity])).toEqual([["rls_enabled_no_policy", "low"]]);
  });

  it("does not flag tables that are revoked from the API roles", () => {
    expect(sql("create table public.t (id int);\nrevoke all on public.t from anon, authenticated;")).toEqual([]);
  });

  it("treats auth.uid() is not null as login-only, not ownership", () => {
    const f = sql(`create table public.t (id int, user_id uuid);
alter table public.t enable row level security;
create policy p on public.t for update to authenticated using (auth.uid() is not null);`);
    expect(f.map((x) => [x.ruleId, x.severity])).toEqual([["rls_policy_missing_owner_check", "medium"]]);
  });

  it("checks only the clauses an ALTER POLICY changes", () => {
    const f = sql(`create table public.t (id int, user_id uuid);
alter table public.t enable row level security;
create policy p on public.t for update to authenticated using ((select auth.uid()) = user_id);
alter policy p on public.t to authenticated;
alter policy p on public.t using (true);`);
    expect(f.map((x) => [x.ruleId, x.line])).toEqual([["rls_policy_always_true", 5]]);
  });

  it("raises UPDATE without WHERE to high outside migrations", () => {
    expect(sql("update public.t set a = 1;")[0].severity).toBe("medium");
    expect(sql("update public.t set a = 1;", { kind: "adhoc" })[0].severity).toBe("high");
  });

  it("ignores destructive statements in seed files", () => {
    expect(sql("truncate public.t; delete from public.t;", { kind: "seed" })).toEqual([]);
  });

  it("does not require search_path on SECURITY INVOKER functions", () => {
    expect(sql("create function public.f() returns int language sql as $$ select 1 $$;")).toEqual([]);
  });

  it("accepts search_path fixed later with ALTER FUNCTION", () => {
    const text = "create function public.f() returns int language sql security definer as $$ select 1 $$;\nalter function public.f() set search_path = '';";
    expect(sql(text)).toEqual([]);
  });
});

describe("inline ignore comments", () => {
  it("parses rule lists and reasons", () => {
    const d = parseIgnoreDirectives("select 1;\n-- guardrails-ignore drop_table, truncate: replaced by v2\n// guardrails-ignore all\n");
    expect(d.get(2)).toMatchObject({ rules: ["drop_table", "truncate"], reason: "replaced by v2" });
    expect(d.get(3)).toMatchObject({ rules: ["all"], reason: "" });
  });
});

describe("config globs", () => {
  it("follows gitignore semantics for ** and *", () => {
    expect(globToRegExp("test/fixtures/**").test("test/fixtures/bad/a.sql")).toBe(true);
    expect(globToRegExp("*.sql").test("dir/a.sql")).toBe(true);
    expect(globToRegExp("scratch/*.sql").test("scratch/a.sql")).toBe(true);
    expect(globToRegExp("scratch/*.sql").test("other/scratch/a.sql")).toBe(false);
    expect(globToRegExp("supabase/**/*.sql").test("supabase/migrations/1.sql")).toBe(true);
  });
});

describe("secrets", () => {
  it("decodes the Supabase JWT role", () => {
    expect(decodeJwt(SERVICE_JWT)?.role).toBe("service_role");
    expect(decodeJwt(ANON_JWT)?.role).toBe("anon");
    expect(decodeJwt("not.a.jwt")).toBeUndefined();
  });

  it("tells the anon key and the service_role key apart in client code", () => {
    const code = `"use client";\nconst a = "${ANON_JWT}";\nconst b = "${SERVICE_JWT}";\n`;
    const f = scanSecrets("src/x.tsx", code, NO_HINTS);
    expect(f.map((x) => [x.ruleId, x.line])).toEqual([["service_role_key_exposed", 3]]);
  });

  it("flags new-style sb_secret_ keys and ignores sb_publishable_ keys", () => {
    const f = scanSecrets("lib/a.ts", `const s = "sb_secret_abcdefghijklmnopqrstuv";\nconst p = "sb_publishable_abcdefghijklmnopqrstuv";\n`, NO_HINTS);
    expect(f.map((x) => [x.ruleId, x.line])).toEqual([["service_role_key_exposed", 1]]);
  });

  it("downgrades Supabase's public local-development service key to medium", () => {
    const f = scanSecrets(".env.local", `NEXT_PUBLIC_SUPABASE_KEY=${LOCAL_SERVICE_JWT}\n`, NO_HINTS, () => true);
    expect(f.map((x) => [x.ruleId, x.severity])).toEqual([["service_role_key_exposed", "medium"]]);
  });

  it("treats src/ of a Vite app as client code", () => {
    const code = "const k = import.meta.env.SUPABASE_SERVICE_ROLE_KEY;\n";
    expect(scanSecrets("src/api.ts", code, { clientSourceDirs: ["src"] }).map((x) => x.ruleId)).toEqual(["service_role_key_in_client"]);
    expect(scanSecrets("src/api.ts", code, NO_HINTS)).toEqual([]);
    expect(scanSecrets("supabase/functions/admin/index.ts", code, { clientSourceDirs: ["supabase/functions"] })).toEqual([]);
  });

  it("does not flag secret names in server-only env vars or empty placeholders", () => {
    const env = "SUPABASE_SERVICE_ROLE_KEY=\nNEXT_PUBLIC_SUPABASE_ANON_KEY=\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=x\n";
    expect(scanSecrets(".env.example", env, NO_HINTS, () => false)).toEqual([]);
  });

  it("warns when an env file with a real server secret is not gitignored", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-git-"));
    execFileSync("git", ["init", "-q"], { cwd: dir });
    fs.writeFileSync(path.join(dir, ".env"), `SUPABASE_SERVICE_ROLE_KEY=${SERVICE_JWT}\n`);
    const before = await checkTargets(["."], dir, { config: defaultConfig(dir) });
    expect(before.findings.map((f) => f.ruleId)).toEqual(["env_file_not_gitignored"]);
    fs.writeFileSync(path.join(dir, ".gitignore"), ".env\n");
    const after = await checkTargets([".env"], dir, { config: defaultConfig(dir) });
    expect(after.findings).toEqual([]);
  });
});

describe("shell SQL extraction", () => {
  it("finds SQL in -c strings, heredocs and -f files", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sbg-sh-"));
    fs.writeFileSync(path.join(dir, "fix.sql"), "drop table public.x;");
    expect(extractSql(`psql -c "truncate public.t"`, dir)).toEqual(["truncate public.t"]);
    expect(extractSql("psql <<EOF\ndelete from t;\nEOF", dir)).toEqual(["delete from t;"]);
    expect(extractSql("psql -f fix.sql", dir)).toEqual(["drop table public.x;"]);
    expect(extractSql(`echo "hello world"`, dir)).toEqual([]);
  });
});

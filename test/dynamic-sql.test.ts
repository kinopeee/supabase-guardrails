import { beforeAll, describe, expect, it } from "vitest";
import { analyzeSql } from "../src/sql/analyzer";
import { initParser } from "../src/sql/parser";

beforeAll(() => initParser());

function analyze(files: Array<{ path: string; content: string }>) {
  return analyzeSql(
    files.map((f) => ({ ...f, kind: "migration" as const })),
    { supabase: true, exposedSchemas: ["public"] },
  ).filter((f) => f.ruleId === "dynamic_sql_injection");
}

describe("dynamic_sql_injection data flow", () => {
  it("traces a declaration default expression", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_default.sql",
        content: `create or replace function public.find_notes(p_title text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select row_to_json(x) from (select 1 as id) x where x.id = ' || p_title;
begin
  return query execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("high");
    expect(findings[0].message).toContain("p_title");
  });

  it("matches an executor helper and caller across migration files", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_helper.sql",
        content: `create or replace function public.run_sql_text(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute p_sql;
end;
$$;
`,
      },
      {
        path: "supabase/migrations/20240102000000_caller.sql",
        content: `create or replace function public.find_through_helper(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || p_name);
end;
$$;
`,
      },
    ]);
    expect(findings).toHaveLength(2);
    expect(findings.find((f) => f.file.endsWith("helper.sql"))?.severity).toBe("high");
    expect(findings.find((f) => f.file.endsWith("caller.sql"))?.severity).toBe("medium");
  });
});

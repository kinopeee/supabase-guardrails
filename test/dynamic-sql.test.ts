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


  it("understands positional and width-consuming format specifiers", () => {
    const width = analyze([
      {
        path: "supabase/migrations/20240101000000_width.sql",
        content: `create or replace function public.find_notes(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('select %*s', 0, p_sql);
end;
$$;
`,
      },
    ]);
    expect(width.map((f) => f.severity)).toEqual(["high"]);

    const positional = analyze([
      {
        path: "supabase/migrations/20240101000000_position.sql",
        content: `create or replace function public.find_notes(p_sort text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('select %1$I order by %s', 'id', p_sort);
end;
$$;
`,
      },
    ]);
    expect(positional.map((f) => f.severity)).toEqual(["high"]);
  });

  it("does not treat := inside a fixed string as an assignment", () => {
    expect(
      analyze([
        {
          path: "supabase/migrations/20240101000000_fixed.sql",
          content: `create or replace function public.fixed_query()
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select 1 /* := */';
end;
$$;
`,
        },
      ]),
    ).toEqual([]);
  });

  it("checks dynamic SQL in exception handlers, CASE branches, and later loop iterations", () => {
    const cases = [
      [
        "exception",
        `begin
  begin
    execute 'select fixed';
  exception when others then
    execute 'select ' || p_input;
  end;
  return query execute 'select 1';
end;`,
      ],
      [
        "case",
        `begin
  case p_input
    when 'unsafe' then execute 'select ' || p_input;
    else execute 'select fixed';
  end case;
  return query execute 'select 1';
end;`,
      ],
      [
        "loop",
        `declare
  v_sql text := 'select fixed';
begin
  while p_input <> '' loop
    execute v_sql;
    v_sql := 'select ' || p_input;
  end loop;
  return query execute 'select 1';
end;`,
      ],
    ] as const;
    for (const [name, body] of cases) {
      const findings = analyze([
        {
          path: `supabase/migrations/20240101000000_${name}.sql`,
          content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
${body}
$$;
`,
        },
      ]);
      expect(findings.some((f) => f.severity === "high"), name).toBe(true);
    }
  });

  it("marks EXECUTE INTO targets as unknown database data", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_into.sql",
        content: `create or replace function public.find_notes()
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  execute 'select x from public.t limit 1' into v_sql;
  execute v_sql;
  return query execute 'select 1';
end;
$$;
`,
      },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("medium");
  });

  it("scans declaration defaults for executor helper calls", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_helper.sql",
        content: `create or replace function public.run_one(p_sql text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v json;
begin
  execute p_sql into v;
  return v;
end;
$$;
`,
      },
      {
        path: "supabase/migrations/20240102000000_caller.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result json := public.run_one('select ' || p_input);
begin
  return query execute 'select 1';
end;
$$;
`,
      },
    ]);
    expect(findings.some((f) => f.file.endsWith("caller.sql") && f.severity === "medium")).toBe(true);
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

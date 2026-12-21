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
    expect(findings.some((f) => f.file.endsWith("caller.sql") && f.severity === "high")).toBe(true);
  });


  it("handles replacement, assignment, aliasing, and control-flow edge cases", () => {
    const replacement = analyze([
      {
        path: "supabase/migrations/20240101000000_original.sql",
        content: `create or replace function public.fixed_later(p_sql text)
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
        path: "supabase/migrations/20240102000000_fix.sql",
        content: `create or replace function public.fixed_later(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select 1';
end;
$$;
`,
      },
    ]);
    expect(replacement).toEqual([]);

    const bodyCases: Array<[string, string, number, string?]> = [
      [
        "format-template",
        `begin
  return query execute format('select row_to_json(x) from ' || '%I x where x.id = %L', 'public.t', p_sql);
end;`,
        0,
      ],
      [
        "select-into",
        `begin
  select 'select fixed' into p_sql;
  execute p_sql;
  return query execute 'select 1';
end;`,
        0,
      ],
      [
        "equals-assignment",
        `declare
  v_sql text;
begin
  v_sql = 'select ' || p_sql;
  execute v_sql;
  return query execute 'select 1';
end;`,
        1,
        "high",
      ],
      [
        "positional-alias",
        `begin
  p_sql := 'select fixed';
  execute $1;
  return query execute 'select 1';
end;`,
        0,
      ],
      [
        "shadowed-param",
        `begin
  declare p_sql text := 'select fixed';
  begin
    execute p_sql;
  end;
  return query execute 'select 1';
end;`,
        1,
        "medium",
      ],
      [
        "early-return",
        `declare
  v_sql text := 'select ' || p_sql;
begin
  if p_sql = 'stop' then
    return;
  else
    v_sql := 'select fixed';
  end if;
  execute v_sql;
  return query execute 'select 1';
end;`,
        0,
      ],
      [
        "unconditional-loop",
        `declare
  v_sql text := 'select ' || p_sql;
begin
  loop
    v_sql := 'select fixed';
    exit;
  end loop;
  execute v_sql;
  return query execute 'select 1';
end;`,
        0,
      ],
    ];
    for (const [name, body, count, severity] of bodyCases) {
      const findings = analyze([
        {
          path: `supabase/migrations/20240101000000_${name}.sql`,
          content: `create or replace function public.find_notes(p_sql text)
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
      expect(findings, name).toHaveLength(count);
      if (severity) expect(findings[0]?.severity, name).toBe(severity);
    }
  });


  it("does not report a later replacement of an unsafe function", () => {
    const definition = (body: string): string => `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  ${body}
end;
$$;
`;
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_replace.sql",
        content: `${definition("return query execute 'select ' || p_input;")}\n${definition("return query execute 'select fixed';")}`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("constant-folds fixed format templates and keeps %L arguments safe", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_format.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('select ' || '%L', p_input);
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("tracks SELECT INTO and equals assignments", () => {
    const safe = analyze([
      {
        path: "supabase/migrations/20240101000000_select_into.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  select 'select fixed' into p_input;
  execute p_input;
end;
$$;
`,
      },
    ]);
    expect(safe).toEqual([]);

    const equals = analyze([
      {
        path: "supabase/migrations/20240101000000_equals.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql = 'select ' || p_input;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(equals.map((f) => f.severity)).toEqual(["high"]);
  });

  it("keeps named and positional parameter aliases in sync", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_alias.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  p_input := 'select fixed';
  execute $1;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("lowers shadowed parameter findings instead of blocking safe SQL", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_shadow.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  declare p_input text := 'select fixed';
  begin
    execute p_input;
  end;
  return query execute 'select 1';
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["medium"]);
  });

  it("does not merge returned branches or zero trips of unconditional loops", () => {
    const returned = analyze([
      {
        path: "supabase/migrations/20240101000000_returned.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  if p_input = 'x' then
    return;
  else
    v_sql := 'select fixed';
  end if;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(returned).toEqual([]);

    const loop = analyze([
      {
        path: "supabase/migrations/20240101000000_loop.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  loop
    v_sql := 'select fixed';
    exit;
  end loop;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(loop).toEqual([]);
  });

  it("does not treat RETURN QUERY as exiting the function", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_return_query.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  if p_input = 'x' then
    return query execute 'select 1';
  else
    v_sql := 'select fixed';
  end if;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("distinguishes scalar and array overloads when replacing functions", () => {
    const definition = (type: string, body: string): string => `create or replace function public.find_notes(p_input ${type})
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  ${body}
end;
$$;
`;
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_overloads.sql",
        content: `${definition("text", "return query execute 'select ' || p_input;")}\n${definition("text[]", "return query execute 'select fixed';")}`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("keeps caller input tainted when a shadowing local is assigned", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_shadow_write.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  declare p_input text := 'select fixed';
  begin
    p_input := 'select fixed';
  end;
  execute p_input;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["medium"]);
  });

  it("keeps the pre-assignment state on a conditional loop exit", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_exit_when.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  loop
    exit when p_input = 'x';
    v_sql := 'select fixed';
  end loop;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("does not discard branches whose exception is caught", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_caught.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  if p_input = 'x' then
    begin
      raise exception 'stop';
    exception when others then
      null;
    end;
  else
    v_sql := 'select fixed';
  end if;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("treats qualified SELECT INTO columns as database values, not caller input", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_qualified.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  select n.fixed_sql into v_sql from public.note_templates n;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["medium"]);
  });

  it("does not constant-fold lossy casted format templates", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_lossy_cast.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('%Lx'::varchar(1) || 's', p_input);
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("does not treat CONTINUE as leaving the loop", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_continue.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  loop
    continue when p_input = 'skip';
    v_sql := 'select fixed';
    exit;
  end loop;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("does not feed taken EXIT paths into the next loop iteration", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_exit_iterations.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select fixed';
begin
  loop
    execute v_sql;
    v_sql := 'select ' || p_input;
    exit when p_input = 'x';
    v_sql := 'select fixed';
  end loop;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("treats mixed return and error branches as not falling through", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_mixed_exit.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text := 'select ' || p_input;
begin
  if p_input = 'x' then
    return;
  else
    raise exception 'stop';
  end if;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("tracks a parameter reset outside a shadowing local scope", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_outer_reset.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  declare p_input text := 'select fixed';
  begin
    null;
  end;
  p_input := 'select fixed';
  execute p_input;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("resolves parameters qualified by the function name", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_qualified_param.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  p_input := 'select fixed';
  execute find_notes.p_input;
end;
$$;
`,
      },
    ]);
    expect(findings).toEqual([]);
  });

  it("lowers shadowed local findings instead of blocking safe nested SQL", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_shadow_local.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := 'select ' || p_input;
  declare v_sql text;
  begin
    v_sql := 'select fixed';
    execute v_sql;
  end;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["medium"]);
  });

  it("does not downgrade outer SQL because of an out-of-scope local", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_shadow_outer.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := 'select ' || p_input;
  declare v_sql text;
  begin
    v_sql := 'select fixed';
  end;
  execute v_sql;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["high"]);
  });

  it("lowers same-line shadowed declarations instead of blocking nested fixed SQL", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_same_line_shadow.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := 'select ' || p_input;
  declare v_sql text; begin
    v_sql := 'select fixed';
    execute v_sql;
  end;
end;
$$;
`,
      },
    ]);
    expect(findings.map((f) => f.severity)).toEqual(["medium"]);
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
    expect(findings.find((f) => f.file.endsWith("caller.sql"))?.severity).toBe("high");
  });

  it("keeps helper callers medium when the input or exposure is uncertain", () => {
    const helper = (schema: string): string => `create or replace function ${schema}.run_sql_text(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute p_sql;
end;
$$;
`;
    const caller = (name: string, schema: string, helperName: string, expression: string): string => `create or replace function ${schema}.${name}(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select * from ${helperName}(${expression});
end;
$$;
`;
    const findings = analyze([
      { path: "supabase/migrations/20240101000000_helper.sql", content: helper("public") },
      { path: "supabase/migrations/20240102000000_unknown.sql", content: caller("unknown_input", "public", "public.run_sql_text", "public.missing_scrub(p_name)") },
      { path: "supabase/migrations/20240103000000_internal.sql", content: caller("internal_caller", "internal", "public.run_sql_text", "'select 1 where 1 = ' || p_name") },
      { path: "supabase/migrations/20240104000000_medium_helper.sql", content: helper("internal") },
      { path: "supabase/migrations/20240105000000_medium_helper_caller.sql", content: caller("medium_helper_caller", "public", "internal.run_sql_text", "'select 1 where 1 = ' || p_name") },
      {
        path: "supabase/migrations/20240106000000_shadowed.sql",
        content: `create or replace function public.shadowed_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  declare p_name text := 'select fixed';
  begin
    return query select * from public.run_sql_text(p_name);
  end;
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("unknown.sql"))?.severity).toBe("medium");
    expect(findings.find((f) => f.file.endsWith("internal.sql"))?.severity).toBe("medium");
    expect(findings.find((f) => f.file.endsWith("medium_helper_caller.sql"))?.severity).toBe("medium");
    expect(findings.find((f) => f.file.endsWith("shadowed.sql"))?.severity).toBe("medium");
  });

  it("matches dangerous helpers by overload argument count", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_helpers.sql",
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

create or replace function public.run_sql_text(p_sql text, p_limit integer)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x';
end;
$$;
`,
      },
      {
        path: "supabase/migrations/20240102000000_safe_overload_caller.sql",
        content: `create or replace function public.safe_overload_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || p_name, 1);
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("helpers.sql"))?.severity).toBe("high");
    expect(findings.some((f) => f.file.endsWith("safe_overload_caller.sql"))).toBe(false);
  });

  it("uses the pinned search path for SQL helper lookup", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_helpers.sql",
        content: `create schema if not exists private;

create or replace function public.clean_input(p_input text)
returns text
language sql
as $$ select p_input $$;

create or replace function private.clean_input(p_input text)
returns text
language sql
as $$ select quote_ident(p_input) $$;

create or replace function public.run_sql_text(p_sql text)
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
        path: "supabase/migrations/20240102000000_search_path_caller.sql",
        content: `create or replace function public.search_path_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = private
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || clean_input(p_name));
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("helpers.sql"))?.severity).toBe("high");
    expect(findings.some((f) => f.file.endsWith("search_path_caller.sql"))).toBe(false);
  });

  it("uses the latest SQL helper replacement and its returned expression", () => {
    const helper = `create or replace function public.run_sql_text(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute p_sql;
end;
$$;
`;
    const caller = `create or replace function public.replaced_helper_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || public.clean_input(p_name));
end;
$$;
`;
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_old_helper.sql",
        content: `create or replace function public.clean_input(p_input text)
returns text
language sql
as $$ select p_input $$;
`,
      },
      { path: "supabase/migrations/20240102000000_executor.sql", content: helper },
      { path: "supabase/migrations/20240103000000_caller.sql", content: caller },
      {
        path: "supabase/migrations/20240104000000_new_helper.sql",
        content: `create or replace function public.clean_input(p_input text)
returns text
language sql
as $$ return quote_ident(p_input) $$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("executor.sql"))?.severity).toBe("high");
    expect(findings.some((f) => f.file.endsWith("caller.sql"))).toBe(false);
  });

  it("traces the final statement of a multi-statement SQL helper", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_helpers.sql",
        content: `create or replace function public.clean_input(p_input text)
returns text
language sql
as $$
select regexp_replace(p_input, 'x', '', 'g');
select quote_ident(p_input)
$$;

create or replace function public.run_sql_text(p_sql text)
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
        path: "supabase/migrations/20240102000000_multi_statement_caller.sql",
        content: `create or replace function public.multi_statement_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || public.clean_input(p_name));
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("helpers.sql"))?.severity).toBe("high");
    expect(findings.some((f) => f.file.endsWith("multi_statement_caller.sql"))).toBe(false);
  });

  it("matches a dangerous helper when optional arguments are omitted", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_defaulted_helper.sql",
        content: `create or replace function public.run_sql_text(p_sql text, p_limit integer default 1)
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
        path: "supabase/migrations/20240102000000_defaulted_caller.sql",
        content: `create or replace function public.defaulted_caller(p_name text)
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
    expect(findings.find((f) => f.file.endsWith("defaulted_caller.sql"))?.severity).toBe("high");
  });

  it("preserves the execution order of parameter indexes in baseline anchors", () => {
    const findings = analyze([{
      path: "supabase/migrations/20240101000000_reverse.sql",
      content: `create function public.run_both(a text, b text) returns void language plpgsql as $$
begin execute b; execute a; end $$;
create function public.caller(p text) returns void language plpgsql as $$
begin perform public.run_both(p, p); end $$;`,
    }]);
    expect(findings.find((f) => f.message.includes("public.caller"))?.anchor).toMatch(/\|helper\|public\.run_both\|1,0$/);
  });

  it("prefers an exact executor over a compatible overload earlier on the search path", () => {
    const findings = analyze([{
      path: "supabase/migrations/20240101000000_exact.sql",
      content: `create function private.run_it(q varchar) returns void language sql as $$ select pg_sleep(0) $$;
create function public.run_it(q text) returns void language plpgsql as $$ begin execute q; end $$;
create function public.caller(p text) returns void language plpgsql set search_path = private, public as $$
begin perform run_it(p); end $$;`,
    }]);
    expect(findings.find((f) => f.message.includes("public.caller"))?.severity).toBe("high");
  });

  it("continues down the search path when an earlier overload does not match", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_overload_path.sql",
        content: `create schema if not exists private;

create or replace function private.clean_input(p_input integer)
returns integer
language sql
as $$ select p_input $$;

create or replace function public.clean_input(p_input text)
returns text
language sql
as $$ select p_input $$;

create or replace function public.run_sql_text(p_sql text)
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
        path: "supabase/migrations/20240102000000_overload_path_caller.sql",
        content: `create or replace function public.overload_path_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = private, public
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || clean_input(p_name));
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("overload_path_caller.sql"))?.severity).toBe("high");
  });

  it("inherits the active search path in an unpinned nested SQL helper", () => {
    const findings = analyze([
      {
        path: "supabase/migrations/20240101000000_nested_path.sql",
        content: `create schema if not exists private;

create or replace function public.clean_input(p_input text)
returns text
language sql
as $$ select quote_ident(p_input) $$;

create or replace function private.clean_input(p_input text)
returns text
language sql
as $$ select p_input $$;

create or replace function private.wrap_input(p_input text)
returns text
language sql
as $$ select clean_input(p_input) $$;

create or replace function public.run_sql_text(p_sql text)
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
        path: "supabase/migrations/20240102000000_nested_path_caller.sql",
        content: `create or replace function public.nested_path_caller(p_name text)
returns setof json
language plpgsql
security definer
set search_path = private
as $$
begin
  return query select * from public.run_sql_text('select 1 where 1 = ' || private.wrap_input(p_name));
end;
$$;
`,
      },
    ]);
    expect(findings.find((f) => f.file.endsWith("nested_path_caller.sql"))?.severity).toBe("high");
  });

  it("matches fix examples to the parameter position", () => {
    const analyzeFragment = (template: string) => analyze([
      {
        path: "supabase/migrations/20240101000000_position.sql",
        content: `create or replace function public.find_notes(p_input text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('${template}', p_input);
end;
$$;
`,
      },
    ])[0];
    const value = analyzeFragment("select * from your_table where your_column = ''%s''");
    expect(value.fix).toContain("using p_input;");
    expect(value.fix).not.toContain("%I");
    expect(value.fix).not.toContain("case p_input");

    const like = analyzeFragment("select * from your_table where your_column ilike ''%%%s%%''");
    expect(like.fix).toContain("'%' || $1 || '%'");
    expect(like.fix).not.toContain("%I");
    expect(like.fix).not.toContain("case p_input");

    const order = analyzeFragment("select * from your_table order by %s");
    expect(order.fix).toContain("case p_input");
    expect(order.fix).not.toContain("%I");
    expect(order.fix).not.toContain("using p_input;");

    const identifier = analyzeFragment("select * from %s");
    expect(identifier.fix).toContain("%I");
    expect(identifier.fix).not.toContain("using p_input;");
    expect(identifier.fix).not.toContain("case p_input");

    const unknown = analyzeFragment("select * from your_table where %s");
    expect(unknown.fix).toContain("using p_input;");
    expect(unknown.fix).toContain("%I");
    expect(unknown.fix).toContain("case p_input");
  });
});

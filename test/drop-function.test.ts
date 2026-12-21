import { beforeAll, describe, expect, it } from "vitest";
import { analyzeSql } from "../src/sql/analyzer";
import { dropFunctionTargets } from "../src/sql/dynamic-sql";
import { initParser, parseSql } from "../src/sql/parser";

beforeAll(() => initParser());

describe("drop function tracking", () => {
  it("reads typed, empty, multiple and cascade forms", () => {
    const parsed = parseSql(`
      drop function if exists public.typed(text);
      drop function public.zero();
      drop function public.bare;
      drop function public.one(text), public.two(integer) cascade;
    `);
    expect(parsed.errors).toEqual([]);
    expect(parsed.statements.map((s) => dropFunctionTargets(s.node))).toEqual([
      [{ nameKey: "public.typed", signature: "public.typed(text)", argsUnspecified: false }],
      [{ nameKey: "public.zero", signature: "public.zero()", argsUnspecified: false }],
      [{ nameKey: "public.bare", signature: "public.bare()", argsUnspecified: true }],
      [
        { nameKey: "public.one", signature: "public.one(text)", argsUnspecified: false },
        { nameKey: "public.two", signature: "public.two(int4)", argsUnspecified: false },
      ],
    ]);
  });

  it("removes only the dropped overload from dynamic SQL analysis", () => {
    const files = [
      {
        path: "20240101000000_functions.sql",
        kind: "migration" as const,
        content: `
create or replace function public.target(gone text)
returns void language plpgsql as $$
begin
  execute 'select ' || gone;
end;
$$;

create or replace function public.target(keep text, extra integer)
returns void language plpgsql as $$
begin
  execute 'select ' || keep;
end;
$$;

create or replace function public.multi_one(x text)
returns void language plpgsql as $$
begin
  execute 'select ' || x;
end;
$$;

create or replace function public.multi_two(x text)
returns void language plpgsql as $$
begin
  execute 'select ' || x;
end;
$$;

create or replace function public.unique_name(x text)
returns void language plpgsql as $$
begin
  execute 'select ' || x;
end;
$$;
`,
      },
      {
        path: "20240102000000_drops.sql",
        kind: "migration" as const,
        content: `
drop function if exists public.target(text);
drop function public.multi_one(text), public.multi_two(text) cascade;
drop function public.unique_name;
`,
      },
    ];
    const findings = analyzeSql(files, { supabase: true, exposedSchemas: ["public"] }).filter((f) => f.ruleId === "dynamic_sql_injection");
    expect(findings).toHaveLength(1);
    expect(findings[0].message).toContain("public.target");
    expect(findings[0].message).toContain("keep");
    expect(findings[0].message).not.toContain("gone");
    expect(findings[0].message).not.toContain("multi_one");
    expect(findings[0].message).not.toContain("multi_two");
    expect(findings[0].message).not.toContain("unique_name");
  });
});

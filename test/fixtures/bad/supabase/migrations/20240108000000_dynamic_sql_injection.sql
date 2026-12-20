-- Direct concatenation with ||.
create or replace function public.find_by_name_concat(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x where x.id = ' || p_name; -- expect: dynamic_sql_injection:high
end;
$$;

-- format %s inserts a text argument.
create or replace function public.find_by_name_format(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('select row_to_json(x) from (select 1 as id) x where x.id = %s', p_name); -- expect: dynamic_sql_injection:high
end;
$$;

-- concat() inserts a text argument.
create or replace function public.find_by_name_concat_func(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute concat('select row_to_json(x) from (select 1 as id) x where x.id = ', p_name); -- expect: dynamic_sql_injection:high
end;
$$;

-- The argument is first stored in a local variable.
create or replace function public.find_by_name_variable(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := 'select row_to_json(x) from (select 1 as id) x where x.id = ' || p_name;
  return query execute v_sql; -- expect: dynamic_sql_injection:high
end;
$$;

-- EXECUTE ... INTO is checked too.
create or replace function public.count_matching(p_name text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  execute 'select count(*) from (select 1 as id) x where x.id = ' || p_name into v_count; -- expect: dynamic_sql_injection:high
  return v_count;
end;
$$;

-- OPEN cursor FOR EXECUTE is checked too.
create or replace function public.open_matching(p_name text)
returns refcursor
language plpgsql
security definer
set search_path = public
as $$
declare
  cur refcursor;
begin
  open cur for execute 'select 1 as id where 1 = ' || p_name; -- expect: dynamic_sql_injection:high
  return cur;
end;
$$;

-- A shared helper that executes text passed by callers.
create or replace function public.run_sql_text(p_sql text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute p_sql; -- expect: dynamic_sql_injection:high
end;
$$;

-- A caller that passes text built from its own argument to the helper.
create or replace function public.find_through_helper(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_where text;
begin
  v_where := '1 = ' || p_name;
  return query select * from public.run_sql_text('select row_to_json(x) from (select 1 as id) x where ' || v_where); -- expect: dynamic_sql_injection:medium
end;
$$;

-- A DO block with an untraced dynamic value is medium, not high.
do $$
declare
  v_sql text;
begin
  v_sql := 'select ' || unknown_input();
  execute v_sql; -- expect: dynamic_sql_injection:medium
end;
$$;

-- Values are bound with USING.
create or replace function public.find_by_name_safe_using(p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x where x.id = $1' using p_name;
end;
$$;

-- format %I and %L quote identifiers and literals.
create or replace function public.find_in_table_safe_format(p_table text, p_name text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute format('select row_to_json(x) from (select 1 as id) x where x.id::text = %L union all select row_to_json(y) from %I y', p_name, p_table);
end;
$$;

-- quote_literal, quote_nullable and quote_ident quote the input.
create or replace function public.find_quoted(p_name text, p_table text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x where x.id = ' || quote_literal(p_name) || ' and x.id is distinct from ' || quote_ident(p_table) || ' and x.id is distinct from ' || quote_nullable(p_name);
end;
$$;

-- The argument chooses between fixed fragments and is never copied.
create or replace function public.list_ordered(p_sort text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order text;
  v_sql text;
begin
  v_order := case p_sort
    when 'id asc' then 'id asc'
    when 'id desc' then 'id desc'
    else 'id asc'
  end;
  v_sql := format('select row_to_json(x) from (select 1 as id) x order by %s', v_order);
  return query execute v_sql;
end;
$$;

-- IF comparisons only choose fixed SQL.
create or replace function public.list_ordered_if(p_sort text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  if p_sort = 'id desc' then
    v_sql := 'select row_to_json(x) from (select 1 as id) x order by id desc';
  else
    v_sql := 'select row_to_json(x) from (select 1 as id) x order by id asc';
  end if;
  return query execute v_sql;
end;
$$;

-- Numeric, uuid, boolean and date inputs cannot carry quote characters after conversion.
create or replace function public.find_typed(p_id integer, p_user uuid, p_flag boolean, p_day date)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x where x.id::text = ' || p_id || ' or x.id::text = ' || p_user || ' or x.id::text = ' || p_flag || ' or x.id::text = ' || p_day;
end;
$$;

-- A fixed string with no arguments is safe.
create or replace function public.fixed_query()
returns setof json
language plpgsql
security definer
set search_path = public
as $$
begin
  return query execute 'select row_to_json(x) from (select 1 as id) x';
end;
$$;

-- language sql cannot execute dynamic SQL.
create or replace function public.sql_language_helper(p_name text)
returns text
language sql
immutable
as $$
  select p_name;
$$;

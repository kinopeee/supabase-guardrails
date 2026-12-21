-- Rewrite the search functions so user input is never concatenated into SQL.
-- Values are passed as bind parameters; sort clauses are built from a column allowlist.

create or replace function public.escape_like(p_input text)
returns text
language sql
immutable
set search_path = public
as $$
  select replace(replace(replace(coalesce(p_input, ''), '\', '\\'), '%', '\%'), '_', '\_')
$$;

-- Accepts "column [asc|desc][, column [asc|desc] ...]" and returns a quoted ORDER BY list.
create or replace function public.build_order_by(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_sort text := coalesce(nullif(btrim(p_sort), ''), p_default);
  v_item text;
  v_parts text[];
  v_column text;
  v_result text[] := '{}';
begin
  foreach v_item in array string_to_array(v_sort, ',') loop
    v_parts := regexp_match(btrim(v_item), '^([A-Za-z_]+)(?:\s+(asc|desc))?$', 'i');
    if v_parts is null then
      raise exception 'invalid sort: %', v_sort using errcode = '22023';
    end if;
    v_column := lower(v_parts[1]);
    if not (v_column = any(p_allowed)) then
      raise exception 'invalid sort column: %', v_column using errcode = '22023';
    end if;
    v_result := v_result || format('%I %s', v_column, coalesce(lower(v_parts[2]), 'asc'));
  end loop;
  return array_to_string(v_result, ', ');
end;
$$;

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_pattern text := '%' || public.escape_like(p_keyword) || '%';
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (coalesce(p_keyword, '') = ''
           or concat_ws(' ', c.customer_code, c.name) ilike v_pattern)
    order by c.customer_code asc;
end;
$$;

create or replace function public.search_products(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_pattern text := '%' || public.escape_like(p_keyword) || '%';
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (coalesce(p_keyword, '') = ''
           or concat_ws(' ', p.product_code, p.name) ilike v_pattern)
    order by p.product_code asc;
end;
$$;

create or replace function public.list_orders(p_status text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(o)
    from public.orders o
    where o.branch_id = v_branch
      and (coalesce(p_status, '') = '' or o.status = p_status)
    order by o.order_date desc;
end;
$$;

create or replace function public.list_invoices(p_keyword text default '', p_sort text default 'invoice_date desc')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_order text;
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order := public.build_order_by(
    p_sort,
    array['invoice_no', 'order_id', 'invoice_date', 'due_date', 'amount', 'status'],
    'invoice_date desc'
  );
  return query execute format(
    'select row_to_json(t) from (
       select * from public.invoices
       where branch_id = $1
         and ($2 = '''' or invoice_no ilike $3)
       order by %s, id
     ) t',
    v_order
  ) using v_branch, coalesce(p_keyword, ''), '%' || public.escape_like(p_keyword) || '%';
end;
$$;

create or replace function public.lookup_inventory(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_pattern text := '%' || public.escape_like(p_keyword) || '%';
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(i)
    from public.inventory i
    where i.branch_id = v_branch
      and (coalesce(p_keyword, '') = ''
           or concat_ws(' ', i.warehouse, i.product_id::text) ilike v_pattern)
    order by i.warehouse asc;
end;
$$;

drop function if exists public.run_search(text, text, text);
drop function if exists public.clean_input(text);

revoke all on function public.escape_like(text) from public, anon, authenticated;
revoke all on function public.build_order_by(text, text[], text) from public, anon, authenticated;

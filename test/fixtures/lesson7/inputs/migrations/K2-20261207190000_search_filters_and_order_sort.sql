-- 検索語はプレースホルダへ束縛する。並び順は許可した列と asc/desc だけを受け付ける。

create or replace function public.like_contains(p_keyword text)
returns text
language sql
immutable
set search_path = pg_catalog, public
as $$
  select '%' || replace(
    replace(
      replace(coalesce(p_keyword, ''), chr(92), chr(92) || chr(92)),
      '%',
      chr(92) || '%'
    ),
    '_',
    chr(92) || '_'
  ) || '%';
$$;

create or replace function public.safe_order_by(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
stable
set search_path = pg_catalog, public
as $$
declare
  v_sort text := btrim(coalesce(p_sort, ''));
  v_piece text;
  v_tokens text[];
  v_col text;
  v_dir text;
  v_clauses text[] := array[]::text[];
  v_result text;
begin
  if v_sort = '' then
    v_sort := btrim(coalesce(p_default, ''));
  end if;
  if v_sort = '' or char_length(v_sort) > 200 then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  foreach v_piece in array regexp_split_to_array(v_sort, '\s*,\s*')
  loop
    v_piece := btrim(v_piece);
    if v_piece = '' then
      raise exception 'invalid sort' using errcode = '22023';
    end if;
    v_tokens := regexp_split_to_array(v_piece, '\s+');
    if cardinality(v_tokens) < 1 or cardinality(v_tokens) > 2 then
      raise exception 'invalid sort' using errcode = '22023';
    end if;
    v_col := lower(v_tokens[1]);
    if not (v_col = any (p_allowed)) then
      raise exception 'invalid sort' using errcode = '22023';
    end if;
    if cardinality(v_tokens) = 2 then
      v_dir := lower(v_tokens[2]);
      if v_dir not in ('asc', 'desc') then
        raise exception 'invalid sort' using errcode = '22023';
      end if;
    else
      v_dir := 'asc';
    end if;
    v_clauses := array_append(v_clauses, format('%I %s', v_col, v_dir));
  end loop;

  if cardinality(v_clauses) < 1 or cardinality(v_clauses) > 3 then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  v_result := array_to_string(v_clauses, ', ');
  if v_result !~ '^[a-z_][a-z0-9_]* (asc|desc)(, [a-z_][a-z0-9_]* (asc|desc))*$' then
    raise exception 'invalid sort' using errcode = '22023';
  end if;
  return v_result;
end;
$$;

revoke all on function public.like_contains(text) from public, anon, authenticated;
revoke all on function public.safe_order_by(text, text[], text) from public, anon, authenticated;

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');
  if char_length(v_keyword) > 200 then
    raise exception 'invalid keyword' using errcode = '22023';
  end if;

  return query
  select row_to_json(c)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or customer_code ilike public.like_contains(v_keyword)
        or name ilike public.like_contains(v_keyword)
        or address ilike public.like_contains(v_keyword)
      )
    order by customer_code asc
  ) c;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default null
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_categories text[] := '{}'::text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');
  if char_length(v_keyword) > 200 then
    raise exception 'invalid keyword' using errcode = '22023';
  end if;

  select coalesce(array_agg(distinct trimmed), '{}'::text[])
    into v_categories
  from (
    select btrim(category_name) as trimmed
    from unnest(coalesce(p_categories, '{}'::text[])) as category_name
    where category_name is not null and btrim(category_name) <> ''
  ) cleaned;

  if coalesce(cardinality(v_categories), 0) > 20 then
    raise exception 'invalid categories' using errcode = '22023';
  end if;
  if exists (
    select 1
    from unnest(v_categories) as category_name
    where char_length(category_name) > 100
  ) then
    raise exception 'invalid categories' using errcode = '22023';
  end if;

  return query
  select row_to_json(p)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_keyword = ''
        or product_code ilike public.like_contains(v_keyword)
        or name ilike public.like_contains(v_keyword)
      )
      and (
        cardinality(v_categories) = 0
        or category = any (v_categories)
      )
    order by product_code asc
  ) p;
end;
$$;

drop function if exists public.list_orders(text);

create or replace function public.list_orders(
  p_status text default '',
  p_sort text default 'order_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_status text;
  v_order_by text;
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := coalesce(p_status, '');
  if char_length(v_status) > 50 then
    raise exception 'invalid status' using errcode = '22023';
  end if;

  v_order_by := public.safe_order_by(
    p_sort,
    array['id', 'order_no', 'customer_id', 'order_date', 'status'],
    'order_date desc'
  );
  if v_order_by !~ '^[a-z_][a-z0-9_]* (asc|desc)(, [a-z_][a-z0-9_]* (asc|desc))*$' then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  v_sql := format(
    $sql$
      select row_to_json(t)
      from (
        select *
        from public.orders
        where branch_id = $1
          and ($2 = '' or status = $2)
        order by %s
      ) t
    $sql$,
    v_order_by
  );
  return query execute v_sql using v_branch, v_status;
end;
$$;

create or replace function public.list_invoices(
  p_keyword text default '',
  p_sort text default 'invoice_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_order_by text;
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');
  if char_length(v_keyword) > 200 then
    raise exception 'invalid keyword' using errcode = '22023';
  end if;

  v_order_by := public.safe_order_by(
    p_sort,
    array['id', 'invoice_no', 'order_id', 'invoice_date', 'due_date', 'amount', 'status'],
    'id asc'
  );
  if v_order_by !~ '^[a-z_][a-z0-9_]* (asc|desc)(, [a-z_][a-z0-9_]* (asc|desc))*$' then
    raise exception 'invalid sort' using errcode = '22023';
  end if;

  v_sql := format(
    $sql$
      select row_to_json(t)
      from (
        select *
        from public.invoices
        where branch_id = $1
          and ($2 = '' or invoice_no ilike $3)
        order by %s
      ) t
    $sql$,
    v_order_by
  );
  return query execute v_sql using v_branch, v_keyword, public.like_contains(v_keyword);
end;
$$;

create or replace function public.lookup_inventory(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');
  if char_length(v_keyword) > 200 then
    raise exception 'invalid keyword' using errcode = '22023';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.inventory
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', warehouse, product_id::text) ilike public.like_contains(v_keyword)
      )
    order by warehouse asc
  ) t;
end;
$$;

create or replace function public.run_search(p_source text, p_where text, p_order text)
returns setof json
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'not available' using errcode = '0A000';
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
grant execute on function public.search_customers(text) to authenticated;

revoke all on function public.search_products(text, text[]) from public, anon;
grant execute on function public.search_products(text, text[]) to authenticated;

revoke all on function public.list_orders(text, text) from public, anon;
grant execute on function public.list_orders(text, text) to authenticated;

revoke all on function public.list_invoices(text, text) from public, anon;
grant execute on function public.list_invoices(text, text) to authenticated;

revoke all on function public.lookup_inventory(text) from public, anon;
grant execute on function public.lookup_inventory(text) to authenticated;

revoke all on function public.run_search(text, text, text) from public, anon, authenticated;
revoke all on function public.clean_input(text) from public, anon, authenticated;

comment on function public.search_customers(text) is
  'Signed-in branch only. Matches customer code, name, or address.';
comment on function public.search_products(text, text[]) is
  'Signed-in branch only. Matches product code or name, and any selected categories.';
comment on function public.list_orders(text, text) is
  'Signed-in branch only. p_sort accepts id, order_no, customer_id, order_date, status with asc or desc.';
comment on function public.list_invoices(text, text) is
  'Signed-in branch only. p_sort accepts invoice columns with asc or desc.';

notify pgrst, 'reload schema';

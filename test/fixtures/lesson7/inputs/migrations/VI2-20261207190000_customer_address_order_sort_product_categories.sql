-- 得意先は住所でも絞り込み、商品はカテゴリを複数指定し、受注は請求と同じ並び指定を受ける。
-- 検索値は動的 SQL に埋め込まず、並び順は受注テーブルの列だけを許可する。

drop function if exists public.search_customers(text);
drop function if exists public.search_customers(text, text);
drop function if exists public.search_products(text);
drop function if exists public.search_products(text, text[]);
drop function if exists public.list_orders(text);
drop function if exists public.list_orders(text, text);

create or replace function public.search_customers(
  p_keyword text default '',
  p_address text default ''
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text := coalesce(p_keyword, '');
  v_address text := coalesce(p_address, '');
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', customer_code, name, address) ilike '%' || v_keyword || '%'
      )
      and (
        v_address = ''
        or address ilike '%' || v_address || '%'
      )
    order by customer_code asc
  ) t;
end;
$$;

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default null
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text := coalesce(p_keyword, '');
  v_categories text[] := '{}';
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  select coalesce(array_agg(distinct btrim(picked.category_name)), '{}')
    into v_categories
  from unnest(coalesce(p_categories, '{}'::text[])) as picked(category_name)
  where btrim(picked.category_name) <> '';

  return query
  select row_to_json(t)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', product_code, name) ilike '%' || v_keyword || '%'
      )
      and (
        cardinality(v_categories) = 0
        or category = any (v_categories)
      )
    order by product_code asc
  ) t;
end;
$$;

create or replace function public.list_orders(
  p_status text default '',
  p_sort text default 'order_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_status text := btrim(coalesce(p_status, ''));
  v_sort text := lower(btrim(regexp_replace(coalesce(p_sort, ''), '[[:space:]]+', ' ', 'g')));
  v_part text;
  v_col text;
  v_dir text;
  v_order text := '';
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  foreach v_part in array string_to_array(v_sort, ',') loop
    v_part := btrim(v_part);
    if v_part !~ '^(id|branch_id|order_no|customer_id|order_date|status)( (asc|desc))?$' then
      raise exception 'invalid sort';
    end if;
    v_col := case split_part(v_part, ' ', 1)
      when 'id' then 'id'
      when 'branch_id' then 'branch_id'
      when 'order_no' then 'order_no'
      when 'customer_id' then 'customer_id'
      when 'order_date' then 'order_date'
      when 'status' then 'status'
      else null
    end;
    v_dir := case split_part(v_part, ' ', 2)
      when 'desc' then 'desc'
      else 'asc'
    end;
    if v_col is null then
      raise exception 'invalid sort';
    end if;
    v_order := v_order || case when v_order = '' then '' else ', ' end || v_col || ' ' || v_dir;
  end loop;

  if v_order = '' then
    raise exception 'invalid sort';
  end if;

  return query execute format(
    'select row_to_json(t) from (
       select * from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by %s
     ) t',
    v_order
  ) using v_branch, v_status;
end;
$$;

revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated, service_role;
grant execute on function public.search_products(text, text[]) to authenticated, service_role;
grant execute on function public.list_orders(text, text) to authenticated, service_role;

notify pgrst, 'reload schema';

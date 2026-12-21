-- 得意先は住所でも検索する。受注は請求と同じく並べ替え指定を受ける。
-- 商品は複数カテゴリで絞り込める。並べ替えは列と方向だけを許可する。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_pattern text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := btrim(coalesce(p_keyword, ''));
  v_pattern := '%' || replace(replace(replace(v_keyword, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select row_to_json(t)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', customer_code, name, address) ilike v_pattern escape '\'
      )
    order by customer_code asc
  ) t;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default null
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_pattern text;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := btrim(coalesce(p_keyword, ''));
  v_pattern := '%' || replace(replace(replace(v_keyword, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  select coalesce(array_agg(distinct btrim(category_name)), '{}'::text[])
    into v_categories
  from unnest(coalesce(p_categories, array[]::text[])) as category_name
  where btrim(category_name) <> '';

  return query
  select row_to_json(t)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', product_code, name) ilike v_pattern escape '\'
      )
      and (
        cardinality(v_categories) = 0
        or category = any (v_categories)
      )
    order by product_code asc
  ) t;
end;
$$;

drop function if exists public.list_orders(text);

create or replace function public.list_orders(
  p_status text default '',
  p_sort text default 'order_date desc'
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_status text;
  v_parts text[];
  v_column text;
  v_dir text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  v_parts := regexp_split_to_array(
    lower(btrim(coalesce(nullif(btrim(coalesce(p_sort, '')), ''), 'order_date desc'))),
    '\s+'
  );
  if cardinality(v_parts) = 1 then
    v_parts := array[v_parts[1], 'asc'];
  end if;
  if cardinality(v_parts) <> 2
     or v_parts[1] not in ('id', 'order_no', 'customer_id', 'order_date', 'status')
     or v_parts[2] not in ('asc', 'desc') then
    raise exception 'invalid sort';
  end if;
  v_column := v_parts[1];
  v_dir := v_parts[2];

  return query
  select row_to_json(t)
  from (
    select *
    from public.orders
    where branch_id = v_branch
      and (v_status = '' or status = v_status)
    order by
      case when v_column = 'id' and v_dir = 'asc' then id end asc,
      case when v_column = 'id' and v_dir = 'desc' then id end desc,
      case when v_column = 'order_no' and v_dir = 'asc' then order_no end asc,
      case when v_column = 'order_no' and v_dir = 'desc' then order_no end desc,
      case when v_column = 'customer_id' and v_dir = 'asc' then customer_id end asc,
      case when v_column = 'customer_id' and v_dir = 'desc' then customer_id end desc,
      case when v_column = 'order_date' and v_dir = 'asc' then order_date end asc,
      case when v_column = 'order_date' and v_dir = 'desc' then order_date end desc,
      case when v_column = 'status' and v_dir = 'asc' then status end asc,
      case when v_column = 'status' and v_dir = 'desc' then status end desc,
      id asc
  ) t;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

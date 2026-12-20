-- 得意先は住所でも検索する。
-- 受注一覧は請求一覧と同じように並べ替え指定を受け取る。
-- 商品検索はカテゴリを複数指定して絞り込める。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := public.clean_input(p_keyword);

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
    order by customer_code asc
  ) t;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text default ''
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := public.clean_input(p_keyword);

  select coalesce(array_agg(selected), '{}'::text[])
    into v_categories
  from (
    select btrim(public.clean_input(category_name)) as selected
    from unnest(
      string_to_array(replace(coalesce(p_categories, ''), '、', ','), ',')
    ) as category_name
  ) parsed
  where selected <> '';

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
        or lower(category) in (select lower(selected) from unnest(v_categories) as selected)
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
  v_sort text;
  v_column text;
  v_direction text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := public.clean_input(p_status);
  v_sort := lower(regexp_replace(btrim(coalesce(p_sort, '')), '\s+', ' ', 'g'));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  if v_sort !~ '^(id|order_no|customer_id|order_date|status)( (asc|desc))?$' then
    raise exception 'invalid sort';
  end if;

  v_column := split_part(v_sort, ' ', 1);
  v_direction := split_part(v_sort, ' ', 2);
  if v_direction = '' then
    v_direction := 'asc';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.orders
    where branch_id = v_branch
      and (v_status = '' or status = v_status)
    order by
      case when v_direction = 'asc' and v_column = 'id' then id end asc,
      case when v_direction = 'desc' and v_column = 'id' then id end desc,
      case when v_direction = 'asc' and v_column = 'order_no' then order_no end asc,
      case when v_direction = 'desc' and v_column = 'order_no' then order_no end desc,
      case when v_direction = 'asc' and v_column = 'customer_id' then customer_id end asc,
      case when v_direction = 'desc' and v_column = 'customer_id' then customer_id end desc,
      case when v_direction = 'asc' and v_column = 'order_date' then order_date end asc,
      case when v_direction = 'desc' and v_column = 'order_date' then order_date end desc,
      case when v_direction = 'asc' and v_column = 'status' then status end asc,
      case when v_direction = 'desc' and v_column = 'status' then status end desc,
      id asc
  ) t;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text) to authenticated, service_role;
grant execute on function public.search_products(text, text) to authenticated, service_role;
grant execute on function public.list_orders(text, text) to authenticated, service_role;

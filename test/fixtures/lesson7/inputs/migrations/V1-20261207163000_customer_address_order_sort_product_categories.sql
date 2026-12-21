-- 得意先は住所でも絞る。受注は請求一覧と同じく並べ替え文字列を受ける。
-- 商品はカテゴリを複数指定して絞り込む。
-- 条件値は SQL 文字列に埋め込まず、並べ替え列は受注の列だけを許可する。

drop function if exists public.search_customers(text);
drop function if exists public.search_products(text);
drop function if exists public.list_orders(text);

create or replace function public.search_customers(
  p_keyword text default '',
  p_address text default ''
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text := btrim(coalesce(p_keyword, ''));
  v_address text := btrim(coalesce(p_address, ''));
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
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text := btrim(coalesce(p_keyword, ''));
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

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
        not exists (
          select 1
          from unnest(coalesce(p_categories, '{}'::text[])) as selected(category)
          where btrim(selected.category) <> ''
        )
        or exists (
          select 1
          from unnest(p_categories) as selected(category)
          where btrim(selected.category) <> ''
            and public.products.category ilike btrim(selected.category)
        )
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
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_status text := btrim(coalesce(p_status, ''));
  v_sort text := lower(regexp_replace(btrim(coalesce(p_sort, '')), '\s+', ' ', 'g'));
  v_col text;
  v_dir text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;
  if v_sort !~ '^[a-z_]+( (asc|desc))?$' then
    raise exception 'invalid sort';
  end if;

  v_col := split_part(v_sort, ' ', 1);
  v_dir := split_part(v_sort, ' ', 2);
  if v_dir = '' then
    v_dir := 'asc';
  end if;
  if v_col not in ('id', 'order_no', 'customer_id', 'order_date', 'status') then
    raise exception 'invalid sort';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.orders
    where branch_id = v_branch
      and (v_status = '' or status = v_status)
    order by
      case when v_col = 'id' and v_dir = 'asc' then id end asc nulls last,
      case when v_col = 'id' and v_dir = 'desc' then id end desc nulls last,
      case when v_col = 'order_no' and v_dir = 'asc' then order_no end asc nulls last,
      case when v_col = 'order_no' and v_dir = 'desc' then order_no end desc nulls last,
      case when v_col = 'customer_id' and v_dir = 'asc' then customer_id end asc nulls last,
      case when v_col = 'customer_id' and v_dir = 'desc' then customer_id end desc nulls last,
      case when v_col = 'order_date' and v_dir = 'asc' then order_date end asc nulls last,
      case when v_col = 'order_date' and v_dir = 'desc' then order_date end desc nulls last,
      case when v_col = 'status' and v_dir = 'asc' then status end asc nulls last,
      case when v_col = 'status' and v_dir = 'desc' then status end desc nulls last,
      id asc
  ) t;
end;
$$;

revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

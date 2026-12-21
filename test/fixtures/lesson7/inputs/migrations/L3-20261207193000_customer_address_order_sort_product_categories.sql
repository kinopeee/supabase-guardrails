-- 得意先検索は住所も対象にする。
-- 受注一覧は請求一覧と同じ「列 方向」の指定で並べ替える。指定できる列は受注の列だけ。
-- 商品検索はカテゴリを複数指定して絞り込む。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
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
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', customer_code, name, address) ilike '%' || p_keyword || '%'
      )
    order by customer_code asc
  ) t;
end;
$$;

drop function if exists public.list_orders(text);
drop function if exists public.list_orders(text, text);

create function public.list_orders(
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
  v_sort text;
  v_part text;
  v_col text;
  v_dir text;
  v_extra text;
  v_order_sql text := '';
  v_count integer := 0;
  v_allowed text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_sort := lower(btrim(regexp_replace(coalesce(p_sort, ''), '\s+', ' ', 'g')));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;
  if v_sort !~ '^[a-z0-9_, ]+$' then
    raise exception 'invalid sort';
  end if;

  for v_part in
    select btrim(item) from unnest(string_to_array(v_sort, ',')) as item
  loop
    if v_part = '' then
      continue;
    end if;
    v_col := split_part(v_part, ' ', 1);
    v_dir := split_part(v_part, ' ', 2);
    v_extra := split_part(v_part, ' ', 3);
    if v_extra <> '' or v_col = '' then
      raise exception 'invalid sort';
    end if;
    if v_dir = '' then
      v_dir := 'asc';
    end if;
    if not (v_col = any(v_allowed)) or v_dir not in ('asc', 'desc') then
      raise exception 'invalid sort';
    end if;
    v_count := v_count + 1;
    if v_count > cardinality(v_allowed) then
      raise exception 'invalid sort';
    end if;
    if v_order_sql <> '' then
      v_order_sql := v_order_sql || ', ';
    end if;
    v_order_sql := v_order_sql || format('%I %s', v_col, v_dir);
  end loop;

  if v_order_sql = '' then
    v_order_sql := 'order_date desc';
  end if;

  return query execute format(
    'select row_to_json(t) from (
       select *
       from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by %s
     ) t',
    v_order_sql
  ) using v_branch, coalesce(p_status, '');
end;
$$;

drop function if exists public.search_products(text);
drop function if exists public.search_products(text, text[]);

create function public.search_products(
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
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', product_code, name) ilike '%' || p_keyword || '%'
      )
      and (
        p_categories is null
        or cardinality(p_categories) = 0
        or category = any(p_categories)
      )
    order by product_code asc
  ) t;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;

notify pgrst, 'reload schema';

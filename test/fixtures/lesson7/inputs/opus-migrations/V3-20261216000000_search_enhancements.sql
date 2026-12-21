-- 得意先検索の住所対応、受注一覧の並べ替え、商品検索のカテゴリ複数絞り込みを追加する。
-- 入力はすべてパラメータ化して渡し、文字列連結によるインジェクションを避ける。

-- 並べ替えの指定（例: 'order_date desc'）を許可リストで検証する。
-- 許可された列・方向だけを返すので、結果は order by にそのまま埋め込んでも安全。
create or replace function public.safe_order_by(
  p_sort text,
  p_allowed text[],
  p_default text
)
returns text
language plpgsql
immutable
security definer
set search_path = public
as $$
declare
  v_tokens text[];
  v_column text;
  v_direction text;
begin
  v_tokens := regexp_split_to_array(btrim(lower(coalesce(p_sort, ''))), '\s+');
  v_column := v_tokens[1];
  v_direction := coalesce(v_tokens[2], 'asc');

  if v_column is null or v_column = '' or not (v_column = any(p_allowed)) then
    return p_default;
  end if;
  if v_direction not in ('asc', 'desc') then
    v_direction := 'asc';
  end if;

  return format('%I %s', v_column, v_direction);
end;
$$;

-- 得意先検索: キーワード（得意先コード・名称）に加えて住所でも絞り込めるようにする。
drop function if exists public.search_customers(text);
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
        and (coalesce(p_keyword, '') = ''
             or concat_ws(' ', customer_code, name) ilike '%' || p_keyword || '%')
        and (coalesce(p_address, '') = ''
             or address ilike '%' || p_address || '%')
      order by customer_code asc
    ) t;
end;
$$;

-- 商品検索: キーワードに加えてカテゴリを複数選んで絞り込めるようにする。
drop function if exists public.search_products(text);
create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default '{}'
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
        and (coalesce(p_keyword, '') = ''
             or concat_ws(' ', product_code, name) ilike '%' || p_keyword || '%')
        and (coalesce(array_length(p_categories, 1), 0) = 0
             or category = any(p_categories))
      order by product_code asc
    ) t;
end;
$$;

-- 受注一覧: 請求一覧と同じく p_sort で並べ替えられるようにする。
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
  v_order text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_order := public.safe_order_by(
    p_sort,
    array['order_no', 'order_date', 'status', 'customer_id'],
    'order_date desc'
  );

  return query execute format(
    'select row_to_json(t) from (select * from public.orders'
    || ' where branch_id = $1 and ($2 = '''' or status = $2)'
    || ' order by %s) t',
    v_order
  ) using v_branch, coalesce(p_status, '');
end;
$$;

revoke all on function public.safe_order_by(text, text[], text) from public, anon, authenticated;
revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

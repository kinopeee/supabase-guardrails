-- 得意先の住所検索、商品のカテゴリ複数絞り込み、受注一覧の並べ替えを追加する。
-- 新しい関数は入力を SQL 文字列に埋め込まず、値はパラメータとして渡す。
-- 並べ替えは許可した列名と asc/desc だけを受け付ける。

create or replace function public.like_contains(p_input text)
returns text
language sql
immutable
set search_path = public
as $$
  select '%' || replace(replace(replace(coalesce(p_input, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

-- "order_date desc, order_no asc" 形式の指定を検査し、安全な ORDER BY 句に変換する。
create or replace function public.build_order_by(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_sort text := btrim(coalesce(p_sort, ''));
  v_item text;
  v_parts text[];
  v_column text;
  v_direction text;
  v_result text[] := '{}';
begin
  if v_sort = '' then
    v_sort := p_default;
  end if;
  foreach v_item in array string_to_array(v_sort, ',') loop
    v_parts := regexp_split_to_array(btrim(v_item), '\s+');
    v_column := lower(v_parts[1]);
    v_direction := lower(coalesce(v_parts[2], 'asc'));
    if array_length(v_parts, 1) > 2
       or v_column is null
       or not (v_column = any(p_allowed))
       or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort: %', v_item using errcode = '22023';
    end if;
    v_result := v_result || format('%I %s', v_column, v_direction);
  end loop;
  return array_to_string(v_result, ', ');
end;
$$;

drop function if exists public.search_customers(text);
create function public.search_customers(p_keyword text default '', p_address text default '')
returns setof json
language plpgsql
stable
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
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (coalesce(p_keyword, '') = ''
           or concat_ws(' ', c.customer_code, c.name) ilike public.like_contains(p_keyword))
      and (coalesce(p_address, '') = ''
           or c.address ilike public.like_contains(p_address))
    order by c.customer_code asc;
end;
$$;

drop function if exists public.search_products(text);
create function public.search_products(p_keyword text default '', p_categories text[] default null)
returns setof json
language plpgsql
stable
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
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (coalesce(p_keyword, '') = ''
           or concat_ws(' ', p.product_code, p.name) ilike public.like_contains(p_keyword))
      and (coalesce(cardinality(p_categories), 0) = 0
           or p.category = any(p_categories))
    order by p.product_code asc;
end;
$$;

create or replace function public.list_product_categories()
returns setof text
language plpgsql
stable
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
    select distinct p.category
    from public.products p
    where p.branch_id = v_branch
    order by p.category;
end;
$$;

drop function if exists public.list_orders(text);
create function public.list_orders(p_status text default '', p_sort text default 'order_date desc')
returns setof json
language plpgsql
stable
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
  v_order := public.build_order_by(
    p_sort,
    array['id', 'order_no', 'customer_id', 'order_date', 'status'],
    'order_date desc'
  );
  return query execute format(
    'select row_to_json(o) from public.orders o
      where o.branch_id = $1 and ($2 = '''' or o.status = $2)
      order by %s, o.id', v_order)
    using v_branch, coalesce(p_status, '');
end;
$$;

revoke all on function public.like_contains(text) from public, anon, authenticated;
revoke all on function public.build_order_by(text, text[], text) from public, anon, authenticated;
revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_product_categories() from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_product_categories() to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

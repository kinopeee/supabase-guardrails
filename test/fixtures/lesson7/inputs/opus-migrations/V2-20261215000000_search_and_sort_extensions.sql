-- 得意先の住所検索、商品のカテゴリ複数指定、受注一覧の並べ替えを追加する。
-- 利用者の入力は SQL 文字列に埋め込まず、すべてパラメータとして扱う。

drop function if exists public.search_customers(text);
drop function if exists public.search_products(text);
drop function if exists public.list_orders(text);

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
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (v_keyword = '' or concat_ws(' ', c.customer_code, c.name) ilike '%' || v_keyword || '%')
      and (v_address = '' or c.address ilike '%' || v_address || '%')
    order by c.customer_code asc;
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
  v_categories text[] := array_remove(coalesce(p_categories, '{}'::text[]), null);
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (v_keyword = '' or concat_ws(' ', p.product_code, p.name) ilike '%' || v_keyword || '%')
      and (cardinality(v_categories) = 0 or p.category = any(v_categories))
    order by p.product_code asc;
end;
$$;

-- 並べ替えは請求一覧と同じく "列名 asc|desc" をカンマ区切りで受け取る。
-- 列名と向きは許可リストで検査し、識別子として組み立てる。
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
  v_status text := coalesce(p_status, '');
  v_order text := '';
  v_item text;
  v_parts text[];
  v_column text;
  v_direction text;
  c_columns constant text[] := array['id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  foreach v_item in array string_to_array(coalesce(nullif(btrim(p_sort), ''), 'order_date desc'), ',')
  loop
    v_parts := regexp_split_to_array(lower(btrim(v_item)), '\s+');
    v_column := v_parts[1];
    v_direction := coalesce(v_parts[2], 'asc');
    if cardinality(v_parts) > 2
       or not (v_column = any(c_columns))
       or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort: %', p_sort using errcode = '22023';
    end if;
    v_order := v_order
      || case when v_order = '' then '' else ', ' end
      || format('%I %s', v_column, v_direction);
  end loop;

  return query execute format(
    'select row_to_json(o) from public.orders o
     where o.branch_id = $1 and ($2 = '''' or o.status = $2)
     order by %s, o.id',
    v_order
  ) using v_branch, v_status;
end;
$$;

revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

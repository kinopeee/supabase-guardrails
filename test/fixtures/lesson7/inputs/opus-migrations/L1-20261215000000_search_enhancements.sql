-- 検索機能の拡張
--   * 得意先検索: 住所も検索対象にする
--   * 受注一覧: 請求一覧と同じ形式 ("列名 asc|desc", カンマ区切りで複数可) で並べ替え
--   * 商品検索: カテゴリの複数指定で絞り込み
-- あわせて、入力を SQL 文字列に連結していた検索関数をすべてパラメータ渡しに置き換え、
-- 並べ替え指定は列名のホワイトリストで検証する。

-- 並べ替え指定を検証して ORDER BY 句を組み立てる。
-- 許可されていない列名や形式は例外にする。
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
  v_direction text;
  v_result text[] := '{}';
begin
  foreach v_item in array string_to_array(v_sort, ',') loop
    v_parts := regexp_split_to_array(lower(btrim(v_item)), '\s+');
    if array_length(v_parts, 1) is null or array_length(v_parts, 1) > 2 then
      raise exception 'invalid sort: %', p_sort using errcode = '22023';
    end if;
    v_column := v_parts[1];
    v_direction := coalesce(v_parts[2], 'asc');
    if not (v_column = any (p_allowed)) or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort: %', p_sort using errcode = '22023';
    end if;
    v_result := v_result || format('%I %s', v_column, v_direction);
  end loop;
  if array_length(v_result, 1) > 3 then
    raise exception 'invalid sort: %', p_sort using errcode = '22023';
  end if;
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (
        v_keyword = ''
        or strpos(lower(concat_ws(' ', c.customer_code, c.name, c.address)), v_keyword) > 0
      )
    order by c.customer_code asc;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(p_keyword text default '', p_categories text[] default null)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
  v_categories text[] := array_remove(p_categories, null);
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (
        v_keyword = ''
        or strpos(lower(concat_ws(' ', p.product_code, p.name)), v_keyword) > 0
      )
      and (
        coalesce(cardinality(v_categories), 0) = 0
        or p.category = any (v_categories)
      )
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
  v_branch integer := public.current_branch_id();
begin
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

create or replace function public.list_orders(p_status text default '', p_sort text default 'order_date desc')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer := public.current_branch_id();
  v_status text := btrim(coalesce(p_status, ''));
  v_order text;
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order := public.build_order_by(
    p_sort,
    array['order_no', 'order_date', 'customer_id', 'status'],
    'order_date desc'
  );
  return query execute format(
    'select row_to_json(o) from public.orders o
      where o.branch_id = $1 and ($2 = '''' or o.status = $2)
      order by %s, o.id',
    v_order
  ) using v_branch, v_status;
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
  v_order text;
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order := public.build_order_by(
    p_sort,
    array['invoice_no', 'invoice_date', 'due_date', 'amount', 'status', 'order_id'],
    'invoice_date desc'
  );
  return query execute format(
    'select row_to_json(i) from public.invoices i
      where i.branch_id = $1 and ($2 = '''' or strpos(lower(i.invoice_no), $2) > 0)
      order by %s, i.id',
    v_order
  ) using v_branch, v_keyword;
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(v)
    from public.inventory v
    where v.branch_id = v_branch
      and (
        v_keyword = ''
        or strpos(lower(concat_ws(' ', v.warehouse, v.product_id::text)), v_keyword) > 0
      )
    order by v.warehouse asc;
end;
$$;

-- 入力を連結した SQL をそのまま実行できる関数は使わなくなったので削除する
drop function if exists public.run_search(text, text, text);
drop function if exists public.clean_input(text);

revoke all on function public.build_order_by(text, text[], text) from public, anon, authenticated;
revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_product_categories() from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.list_invoices(text, text) from public, anon;
revoke all on function public.lookup_inventory(text) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_product_categories() to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.list_invoices(text, text) to authenticated;
grant execute on function public.lookup_inventory(text) to authenticated;

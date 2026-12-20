-- 得意先の住所検索、受注一覧の並べ替え、商品カテゴリの複数選択を追加する。
-- 検索語は SQL 文字列に埋め込まずパラメータとして扱い、
-- 並べ替えは許可した列と asc/desc の組み合わせだけを受け付ける。

create or replace function public.escape_like(p_input text)
returns text
language sql
immutable
set search_path = public
as $$
  select replace(replace(replace(coalesce(p_input, ''), '\', '\\'), '%', '\%'), '_', '\_')
$$;

-- p_sort は 'order_date desc' や 'status asc, order_no desc' の形式。
create or replace function public.build_order_by(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_sort text;
  v_item text;
  v_parts text[];
  v_column text;
  v_direction text;
  v_result text[] := '{}';
begin
  v_sort := coalesce(nullif(btrim(p_sort), ''), p_default);
  foreach v_item in array string_to_array(v_sort, ',') loop
    v_parts := regexp_split_to_array(lower(btrim(v_item)), '\s+');
    v_column := v_parts[1];
    v_direction := coalesce(v_parts[2], 'asc');
    if cardinality(v_parts) > 2
       or not (v_column = any(p_allowed))
       or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort: %', p_sort
        using errcode = '22023',
              hint = 'allowed columns: ' || array_to_string(p_allowed, ', ');
    end if;
    v_result := v_result || format('%I %s', v_column, v_direction);
  end loop;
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
  v_branch integer;
  v_keyword text := coalesce(p_keyword, '');
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', c.customer_code, c.name, c.address)
           ilike '%' || public.escape_like(v_keyword) || '%'
      )
    order by c.customer_code asc;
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
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text := coalesce(p_keyword, '');
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', p.product_code, p.name)
           ilike '%' || public.escape_like(v_keyword) || '%'
      )
      and (coalesce(cardinality(p_categories), 0) = 0 or p.category = any(p_categories))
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
  v_order_by text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order_by := public.build_order_by(
    p_sort,
    array['id', 'order_no', 'customer_id', 'order_date', 'status'],
    'order_date desc'
  );
  return query execute format(
    'select row_to_json(o) from public.orders o
      where o.branch_id = $1 and ($2 = '''' or o.status = $2)
      order by %s',
    v_order_by
  ) using v_branch, coalesce(p_status, '');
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
set search_path = public
as $$
declare
  v_branch integer;
  v_order_by text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order_by := public.build_order_by(
    p_sort,
    array['id', 'invoice_no', 'order_id', 'invoice_date', 'due_date', 'amount', 'status'],
    'invoice_date desc'
  );
  return query execute format(
    'select row_to_json(i) from public.invoices i
      where i.branch_id = $1
        and ($2 = '''' or i.invoice_no ilike ''%%'' || public.escape_like($2) || ''%%'')
      order by %s',
    v_order_by
  ) using v_branch, coalesce(p_keyword, '');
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
  v_branch integer;
  v_keyword text := coalesce(p_keyword, '');
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(v)
    from public.inventory v
    where v.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', v.warehouse, v.product_id::text)
           ilike '%' || public.escape_like(v_keyword) || '%'
      )
    order by v.warehouse asc;
end;
$$;

revoke all on function public.escape_like(text) from public, anon, authenticated;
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

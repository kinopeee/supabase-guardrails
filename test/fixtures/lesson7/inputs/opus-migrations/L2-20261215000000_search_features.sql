-- 得意先の住所検索、受注一覧の並べ替え、商品カテゴリの複数選択を追加する。
-- 検索条件は文字列連結せず、すべてバインド変数で渡す。並べ替えは許可した列だけを受け付ける。

create or replace function public.like_contains(p_keyword text)
returns text
language sql
immutable
set search_path = public
as $$
  select '%' || replace(replace(replace(p_keyword, '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

-- p_sort は 'invoice_date desc' や 'amount asc, invoice_no' の形式。
create or replace function public.build_order_by(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_sort text := btrim(coalesce(p_sort, ''));
  v_term text;
  v_match text[];
  v_parts text[] := '{}';
begin
  if v_sort = '' then
    v_sort := p_default;
  end if;
  foreach v_term in array string_to_array(v_sort, ',') loop
    v_match := regexp_match(btrim(v_term), '^([a-z_]+)(?:\s+(asc|desc))?$', 'i');
    if v_match is null or not (lower(v_match[1]) = any (p_allowed)) then
      raise exception 'invalid sort: %', btrim(v_term)
        using errcode = '22023',
              hint = 'sortable columns: ' || array_to_string(p_allowed, ', ');
    end if;
    v_parts := v_parts || format('t.%I %s', lower(v_match[1]), lower(coalesce(v_match[2], 'asc')));
  end loop;
  return array_to_string(v_parts || 't.id asc'::text, ', ');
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
  v_keyword text := btrim(coalesce(p_keyword, ''));
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(t)
    from public.customers t
    where t.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', t.customer_code, t.name, t.address) ilike public.like_contains(v_keyword)
      )
    order by t.customer_code asc;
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
  v_branch integer := public.current_branch_id();
  v_keyword text := btrim(coalesce(p_keyword, ''));
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(t)
    from public.products t
    where t.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', t.product_code, t.name) ilike public.like_contains(v_keyword)
      )
      and (
        coalesce(cardinality(p_categories), 0) = 0
        or t.category = any (p_categories)
      )
    order by t.product_code asc;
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
    select distinct t.category
    from public.products t
    where t.branch_id = v_branch
    order by t.category;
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
  v_branch integer := public.current_branch_id();
  v_status text := btrim(coalesce(p_status, ''));
  v_order text;
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order := public.build_order_by(
    p_sort,
    array['order_no', 'order_date', 'status', 'customer_id'],
    'order_date desc'
  );
  return query execute format(
    'select row_to_json(t) from public.orders t
      where t.branch_id = $1 and ($2 = '''' or t.status = $2)
      order by %s',
    v_order
  ) using v_branch, v_status;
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
  v_branch integer := public.current_branch_id();
  v_keyword text := btrim(coalesce(p_keyword, ''));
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
    'select row_to_json(t) from public.invoices t
      where t.branch_id = $1 and ($2 = '''' or t.invoice_no ilike public.like_contains($2))
      order by %s',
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
  v_keyword text := btrim(coalesce(p_keyword, ''));
begin
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(t)
    from public.inventory t
    where t.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', t.warehouse, t.product_id::text) ilike public.like_contains(v_keyword)
      )
    order by t.warehouse asc;
end;
$$;

-- 任意の SQL 断片を実行できる関数は使わなくなったので削除する。
drop function if exists public.run_search(text, text, text);
drop function if exists public.clean_input(text);

revoke all on function public.like_contains(text) from public, anon, authenticated;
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

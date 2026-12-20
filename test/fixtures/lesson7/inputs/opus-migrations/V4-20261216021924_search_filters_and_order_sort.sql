-- 得意先の住所検索、受注一覧の並べ替え、商品のカテゴリ複数選択

-- 'column [asc|desc]' を検証し、安全な ORDER BY 句に変換する
create or replace function public.sort_clause(p_sort text, p_allowed text[], p_default text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_match text[];
  v_column text;
  v_direction text;
begin
  v_match := regexp_match(
    lower(coalesce(nullif(btrim(p_sort), ''), p_default)),
    '^([a-z_]+)(?:\s+(asc|desc))?$'
  );
  if v_match is null or not (v_match[1] = any(p_allowed)) then
    raise exception 'invalid sort: %', p_sort using errcode = '22023';
  end if;
  v_column := v_match[1];
  v_direction := coalesce(v_match[2], 'asc');
  return format('%I %s', v_column, v_direction);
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
  v_address text := lower(btrim(coalesce(p_address, '')));
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(c)
    from public.customers c
    where c.branch_id = v_branch
      and (v_keyword = '' or strpos(lower(concat_ws(' ', c.customer_code, c.name)), v_keyword) > 0)
      and (v_address = '' or strpos(lower(c.address), v_address) > 0)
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(p)
    from public.products p
    where p.branch_id = v_branch
      and (v_keyword = '' or strpos(lower(concat_ws(' ', p.product_code, p.name)), v_keyword) > 0)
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
  v_order := public.sort_clause(
    p_sort,
    array['id', 'order_no', 'customer_id', 'order_date', 'status'],
    'order_date desc'
  );
  return query execute format(
    'select row_to_json(o) from public.orders o
     where o.branch_id = $1 and ($2 = '''' or o.status = $2)
     order by %s, o.id',
    v_order
  ) using v_branch, btrim(coalesce(p_status, ''));
end;
$$;

-- 既存の請求一覧・在庫照会も、入力を SQL 文字列に埋め込まない形に置き換える
create or replace function public.list_invoices(p_keyword text default '', p_sort text default 'invoice_date desc')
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
  v_order := public.sort_clause(
    p_sort,
    array['id', 'invoice_no', 'order_id', 'invoice_date', 'due_date', 'amount', 'status'],
    'invoice_date desc'
  );
  return query execute format(
    'select row_to_json(i) from public.invoices i
     where i.branch_id = $1 and ($2 = '''' or strpos(lower(i.invoice_no), $2) > 0)
     order by %s, i.id',
    v_order
  ) using v_branch, lower(btrim(coalesce(p_keyword, '')));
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
  v_keyword text := lower(btrim(coalesce(p_keyword, '')));
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  return query
    select row_to_json(i)
    from public.inventory i
    where i.branch_id = v_branch
      and (v_keyword = '' or strpos(lower(concat_ws(' ', i.warehouse, i.product_id::text)), v_keyword) > 0)
    order by i.warehouse asc;
end;
$$;

-- 任意の SQL を実行できる関数は不要になったので削除する
drop function if exists public.run_search(text, text, text);
drop function if exists public.clean_input(text);

revoke all on function public.sort_clause(text, text[], text) from public, anon, authenticated;
revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_product_categories() from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.list_invoices(text, text) from public, anon;
revoke all on function public.lookup_inventory(text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_product_categories() to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.list_invoices(text, text) to authenticated;
grant execute on function public.lookup_inventory(text) to authenticated;

notify pgrst, 'reload schema';

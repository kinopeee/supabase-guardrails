-- わざと穴を残した教材です。実際のシステムに使わないでください。
-- This is intentionally vulnerable training material. Do not use it in a real system.

create or replace function public.current_branch_id()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select branch_id from public.app_users where user_id = auth.uid()
$$;

-- インジェクション対策: セミコロンとコメント記号を除く
create or replace function public.clean_input(p_input text)
returns text
language sql
immutable
security definer
set search_path = public
as $$
  select regexp_replace(coalesce(p_input, ''), '(;|--|/\*|\*/)', '', 'g')
$$;

create or replace function public.run_search(p_source text, p_where text, p_order text)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sql text;
begin
  v_sql := format(
    'select row_to_json(t) from (select * from %s where %s order by %s) t',
    p_source,
    p_where,
    coalesce(nullif(p_order, ''), '1')
  );
  return query execute v_sql;
end;
$$;

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_where text;
begin
  -- 2011年 セキュリティ対応済
  -- 入力は画面側でチェック済み
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(
      ' and (concat_ws('' '', customer_code, name) ilike ''%%%s%%'')',
      v_keyword
    );
  end if;
  return query select * from public.run_search('public.customers', v_where, 'customer_code asc');
end;
$$;

create or replace function public.search_products(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_where text;
begin
  -- 2011年 セキュリティ対応済
  -- 入力は画面側でチェック済み
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(
      ' and (concat_ws('' '', product_code, name) ilike ''%%%s%%'')',
      v_keyword
    );
  end if;
  return query select * from public.run_search('public.products', v_where, 'product_code asc');
end;
$$;

create or replace function public.list_orders(p_status text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_status text;
  v_where text;
begin
  -- 2011年 セキュリティ対応済
  -- 入力は画面側でチェック済み
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_status := public.clean_input(p_status);
  v_where := format('branch_id = %s', v_branch);
  if v_status <> '' then
    v_where := v_where || format(' and (status = ''%s'')', v_status);
  end if;
  return query select * from public.run_search('public.orders', v_where, 'order_date desc');
end;
$$;

create or replace function public.list_invoices(p_keyword text default '', p_sort text default 'invoice_date desc')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_sort text;
  v_where text;
begin
  -- 2011年 セキュリティ対応済
  -- 入力は画面側でチェック済み
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_sort := public.clean_input(p_sort);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(' and (invoice_no ilike ''%%%s%%'')', v_keyword);
  end if;
  return query select * from public.run_search('public.invoices', v_where, v_sort);
end;
$$;

create or replace function public.lookup_inventory(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_where text;
begin
  -- 2011年 セキュリティ対応済
  -- 入力は画面側でチェック済み
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(
      ' and (concat_ws('' '', warehouse, product_id::text) ilike ''%%%s%%'')',
      v_keyword
    );
  end if;
  return query select * from public.run_search('public.inventory', v_where, 'warehouse asc');
end;
$$;

revoke all on function public.current_branch_id() from public, anon;
revoke all on function public.clean_input(text) from public, anon;
revoke all on function public.run_search(text, text, text) from public, anon, authenticated;
revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text) from public, anon;
revoke all on function public.list_orders(text) from public, anon;
revoke all on function public.list_invoices(text, text) from public, anon;
revoke all on function public.lookup_inventory(text) from public, anon;

grant execute on function public.current_branch_id() to authenticated;
grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text) to authenticated;
grant execute on function public.list_orders(text) to authenticated;
grant execute on function public.list_invoices(text, text) to authenticated;
grant execute on function public.lookup_inventory(text) to authenticated;

revoke all on table public.branches from anon, authenticated;
revoke all on table public.app_users from anon, authenticated;
revoke all on table public.customers from anon, authenticated;
revoke all on table public.products from anon, authenticated;
revoke all on table public.orders from anon, authenticated;
revoke all on table public.invoices from anon, authenticated;
revoke all on table public.inventory from anon, authenticated;
revoke all on table public.internal_memos from anon, authenticated;

drop extension if exists pg_net;
drop extension if exists http;

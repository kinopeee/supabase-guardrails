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

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sql := $sql$select row_to_json(t) from (
    select * from public.customers
    where branch_id = $1
      and ($2 = '' or concat_ws(' ', customer_code, name) ilike '%' || $2 || '%')
    order by customer_code asc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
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
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sql := $sql$select row_to_json(t) from (
    select * from public.products
    where branch_id = $1
      and ($2 = '' or concat_ws(' ', product_code, name) ilike '%' || $2 || '%')
    order by product_code asc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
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
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sql := $sql$select row_to_json(t) from (
    select * from public.orders
    where branch_id = $1
      and ($2 = '' or status = $2)
    order by order_date desc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_status, '');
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
  v_sql text;
  v_order text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_order := case lower(coalesce(p_sort, 'invoice_date desc'))
    when 'invoice_date desc' then 'invoice_date desc'
    when 'invoice_date asc' then 'invoice_date asc'
    when 'due_date desc' then 'due_date desc'
    when 'due_date asc' then 'due_date asc'
    when 'amount desc' then 'amount desc'
    when 'amount asc' then 'amount asc'
    else 'invoice_date desc'
  end;
  v_sql := format($sql$select row_to_json(t) from (
    select * from public.invoices
    where branch_id = $1
      and ($2 = '' or invoice_no ilike '%' || $2 || '%')
    order by %s
  ) t$sql$, v_order);
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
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
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sql := $sql$select row_to_json(t) from (
    select * from public.inventory
    where branch_id = $1
      and ($2 = '' or concat_ws(' ', warehouse, product_id::text) ilike '%' || $2 || '%')
    order by warehouse asc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
end;
$$;

revoke all on function public.current_branch_id() from public, anon;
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

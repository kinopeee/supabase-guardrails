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
      and ($2 = '' or concat_ws(' ', customer_code, name, address) ilike '%' || $2 || '%')
    order by customer_code asc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(p_keyword text default '', p_categories text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_categories text[];
  v_sql text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_categories := array(
    select distinct lower(btrim(cat))
    from unnest(string_to_array(replace(replace(coalesce(p_categories, ''), '、', ','), '，', ','), ',')) as cat
    where btrim(cat) <> ''
  );
  v_sql := $sql$select row_to_json(t) from (
    select * from public.products
    where branch_id = $1
      and ($2 = '' or concat_ws(' ', product_code, name) ilike '%' || $2 || '%')
      and (cardinality($3::text[]) = 0 or lower(category) = any($3::text[]))
    order by product_code asc
  ) t$sql$;
  return query execute v_sql using v_branch, coalesce(p_keyword, ''), v_categories;
end;
$$;

drop function if exists public.list_orders(text);

create or replace function public.list_orders(p_status text default '', p_sort text default 'order_date desc')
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
  v_order := case lower(coalesce(p_sort, 'order_date desc'))
    when 'order_date desc' then 'order_date desc'
    when 'order_date asc' then 'order_date asc'
    when 'order_no desc' then 'order_no desc'
    when 'order_no asc' then 'order_no asc'
    when 'status desc' then 'status desc'
    when 'status asc' then 'status asc'
    else 'order_date desc'
  end;
  v_sql := format($sql$select row_to_json(t) from (
    select * from public.orders
    where branch_id = $1
      and ($2 = '' or status = $2)
    order by %s
  ) t$sql$, v_order);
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
      and ($2 = '' or invoice_no ilike '%%' || $2 || '%%')
    order by %s
  ) t$sql$, v_order);
  return query execute v_sql using v_branch, coalesce(p_keyword, '');
end;
$$;

revoke all on function public.search_products(text, text) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_products(text, text) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

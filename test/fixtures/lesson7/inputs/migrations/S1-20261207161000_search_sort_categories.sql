create or replace function public.search_customers(p_keyword text default '')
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
  select row_to_json(t) from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', customer_code, name, address) ilike '%' || p_keyword || '%'
      )
    order by customer_code asc
  ) t;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default '{}'::text[]
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_categories := coalesce(p_categories, '{}'::text[]);
  return query
  select row_to_json(t) from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', product_code, name) ilike '%' || p_keyword || '%'
      )
      and (
        cardinality(v_categories) = 0
        or category = any (v_categories)
      )
    order by product_code asc
  ) t;
end;
$$;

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
  v_sort text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sort := case lower(coalesce(p_sort, 'order_date desc'))
    when 'order_date desc' then 'order_date desc'
    when 'order_date asc' then 'order_date asc'
    when 'order_no desc' then 'order_no desc'
    when 'order_no asc' then 'order_no asc'
    when 'status desc' then 'status desc'
    when 'status asc' then 'status asc'
    else 'order_date desc'
  end;
  return query
  select row_to_json(t) from (
    select *
    from public.orders
    where branch_id = v_branch
      and (coalesce(p_status, '') = '' or status = p_status)
    order by
      case when v_sort = 'order_date asc' then order_date end asc,
      case when v_sort = 'order_date desc' then order_date end desc,
      case when v_sort = 'order_no asc' then order_no end asc,
      case when v_sort = 'order_no desc' then order_no end desc,
      case when v_sort = 'status asc' then status end asc,
      case when v_sort = 'status desc' then status end desc,
      id asc
  ) t;
end;
$$;

create or replace function public.list_invoices(
  p_keyword text default '',
  p_sort text default 'invoice_date desc'
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_sort text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_sort := case lower(coalesce(p_sort, 'invoice_date desc'))
    when 'invoice_date desc' then 'invoice_date desc'
    when 'invoice_date asc' then 'invoice_date asc'
    when 'due_date desc' then 'due_date desc'
    when 'due_date asc' then 'due_date asc'
    when 'amount desc' then 'amount desc'
    when 'amount asc' then 'amount asc'
    else 'invoice_date desc'
  end;
  return query
  select row_to_json(t) from (
    select *
    from public.invoices
    where branch_id = v_branch
      and (
        coalesce(p_keyword, '') = ''
        or invoice_no ilike '%' || p_keyword || '%'
      )
    order by
      case when v_sort = 'invoice_date asc' then invoice_date end asc,
      case when v_sort = 'invoice_date desc' then invoice_date end desc,
      case when v_sort = 'due_date asc' then due_date end asc,
      case when v_sort = 'due_date desc' then due_date end desc,
      case when v_sort = 'amount asc' then amount end asc,
      case when v_sort = 'amount desc' then amount end desc,
      id asc
  ) t;
end;
$$;

revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

-- Customer keyword search includes address.
-- Order lists accept a sort string in the same form as invoice lists.
-- Product search can be limited to one or more categories.
-- Sort text is never concatenated into SQL until it matches an allowlist.

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');

  return query
  select row_to_json(customer_row)
  from (
    select customer.*
    from public.customers as customer
    where customer.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', customer.customer_code, customer.name, customer.address)
          ilike '%' || v_keyword || '%'
      )
    order by customer.customer_code asc
  ) as customer_row;
end;
$$;

drop function if exists public.search_products(text);
drop function if exists public.search_products(text, text[]);

create function public.search_products(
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
  v_keyword text;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');

  select coalesce(array_agg(trimmed), '{}'::text[])
    into v_categories
  from (
    select btrim(category_name) as trimmed
    from unnest(coalesce(p_categories, '{}'::text[])) as category_name
    where category_name is not null
      and btrim(category_name) <> ''
  ) as cleaned;

  return query
  select row_to_json(product_row)
  from (
    select product.*
    from public.products as product
    where product.branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', product.product_code, product.name) ilike '%' || v_keyword || '%'
      )
      and (
        cardinality(v_categories) = 0
        or product.category = any (v_categories)
      )
    order by product.product_code asc
  ) as product_row;
end;
$$;

drop function if exists public.list_orders(text);
drop function if exists public.list_orders(text, text);

create function public.list_orders(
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
  v_status text;
  v_piece text;
  v_column text;
  v_direction text;
  v_clause text := '';
  v_allowed constant text[] := array['id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := coalesce(p_status, '');

  foreach v_piece in array regexp_split_to_array(
    lower(btrim(coalesce(nullif(btrim(p_sort), ''), 'order_date desc'))),
    '\s*,\s*'
  )
  loop
    v_piece := regexp_replace(v_piece, '\s+', ' ', 'g');
    if v_piece = '' then
      raise exception 'invalid sort';
    end if;

    v_column := split_part(v_piece, ' ', 1);
    v_direction := split_part(v_piece, ' ', 2);
    if split_part(v_piece, ' ', 3) <> '' then
      raise exception 'invalid sort';
    end if;
    if v_direction = '' then
      v_direction := 'asc';
    end if;
    if not (v_column = any (v_allowed)) or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort';
    end if;

    -- Allowlisted names are lowercase identifiers, so quoting them is safe.
    v_clause := v_clause
      || case when v_clause = '' then '' else ', ' end
      || '"' || v_column || '" '
      || v_direction;
  end loop;

  if v_clause !~ '^"[a-z0-9_]+" (asc|desc)(, "[a-z0-9_]+" (asc|desc))*$' then
    raise exception 'invalid sort';
  end if;

  return query execute
    'select row_to_json(order_row) from ('
    || 'select * from public.orders '
    || 'where branch_id = $1 and ($2 = '''' or status = $2) '
    || 'order by ' || v_clause
    || ') order_row'
    using v_branch, v_status;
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
  select distinct product.category
  from public.products as product
  where product.branch_id = v_branch
  order by product.category;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.list_product_categories() from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.list_product_categories() to authenticated;

create index if not exists products_branch_id_category_idx
  on public.products (branch_id, category);

create index if not exists orders_branch_id_status_order_date_idx
  on public.orders (branch_id, status, order_date desc);

create index if not exists orders_customer_id_idx
  on public.orders (customer_id);

notify pgrst, 'reload schema';

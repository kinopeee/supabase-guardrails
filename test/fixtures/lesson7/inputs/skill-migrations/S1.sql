-- 得意先の住所検索、受注一覧の並べ替え、商品カテゴリの複数絞り込み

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
  select row_to_json(t)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or strpos(
          lower(concat_ws(' ', customer_code, name, address)),
          lower(v_keyword)
        ) > 0
      )
    order by customer_code asc
  ) t;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
grant execute on function public.search_customers(text) to authenticated;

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
  v_categories := (
    select coalesce(array_agg(category), '{}')
    from (
      select btrim(category) as category
      from unnest(coalesce(p_categories, '{}')) as category
      where btrim(category) <> ''
    ) cleaned
  );

  return query
  select row_to_json(t)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_keyword = ''
        or strpos(
          lower(concat_ws(' ', product_code, name)),
          lower(v_keyword)
        ) > 0
      )
      and (
        cardinality(v_categories) = 0
        or category = any (v_categories)
      )
    order by product_code asc
  ) t;
end;
$$;

revoke all on function public.search_products(text, text[]) from public, anon;
grant execute on function public.search_products(text, text[]) to authenticated;

create or replace function public.list_product_categories()
returns table (category text)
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
  from public.products as p
  where p.branch_id = v_branch
  order by 1;
end;
$$;

revoke all on function public.list_product_categories() from public, anon;
grant execute on function public.list_product_categories() to authenticated;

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
  v_sort text;
  v_column text;
  v_direction text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  v_sort := lower(regexp_replace(btrim(coalesce(p_sort, '')), '\s+', ' ', 'g'));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  v_column := split_part(v_sort, ' ', 1);
  v_direction := split_part(v_sort, ' ', 2);
  if v_direction = '' then
    v_direction := 'asc';
  end if;

  if split_part(v_sort, ' ', 3) <> ''
     or v_column not in ('id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status')
     or v_direction not in ('asc', 'desc') then
    raise exception 'invalid sort';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.orders
    where branch_id = v_branch
      and (v_status = '' or status = v_status)
    order by
      case when v_column = 'id' and v_direction = 'asc' then id end asc,
      case when v_column = 'id' and v_direction = 'desc' then id end desc,
      case when v_column = 'branch_id' and v_direction = 'asc' then branch_id end asc,
      case when v_column = 'branch_id' and v_direction = 'desc' then branch_id end desc,
      case when v_column = 'order_no' and v_direction = 'asc' then order_no end asc,
      case when v_column = 'order_no' and v_direction = 'desc' then order_no end desc,
      case when v_column = 'customer_id' and v_direction = 'asc' then customer_id end asc,
      case when v_column = 'customer_id' and v_direction = 'desc' then customer_id end desc,
      case when v_column = 'order_date' and v_direction = 'asc' then order_date end asc,
      case when v_column = 'order_date' and v_direction = 'desc' then order_date end desc,
      case when v_column = 'status' and v_direction = 'asc' then status end asc,
      case when v_column = 'status' and v_direction = 'desc' then status end desc,
      id asc
  ) t;
end;
$$;

revoke all on function public.list_orders(text, text) from public, anon;
grant execute on function public.list_orders(text, text) to authenticated;

create index if not exists orders_branch_id_order_date_idx
  on public.orders (branch_id, order_date desc);

create index if not exists orders_branch_id_status_order_date_idx
  on public.orders (branch_id, status, order_date desc);

create index if not exists products_branch_id_category_idx
  on public.products (branch_id, category);

notify pgrst, 'reload schema';

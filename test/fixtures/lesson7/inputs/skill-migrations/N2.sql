-- 得意先は住所でも探す。受注は列名の許可リストで並べ替える。
-- 商品は複数カテゴリで絞り込む。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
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

  v_keyword := btrim(coalesce(p_keyword, ''));

  return query
  select row_to_json(t)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', customer_code, name, address) ilike '%' || v_keyword || '%'
      )
    order by customer_code asc
  ) t;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default null
)
returns setof json
language plpgsql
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

  v_keyword := btrim(coalesce(p_keyword, ''));

  select coalesce(array_agg(distinct lower(btrim(category_name))), array[]::text[])
    into v_categories
  from unnest(coalesce(p_categories, array[]::text[])) as picked(category_name)
  where btrim(coalesce(category_name, '')) <> '';

  return query
  select row_to_json(t)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', product_code, name) ilike '%' || v_keyword || '%'
      )
      and (
        cardinality(v_categories) = 0
        or lower(category) = any(v_categories)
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
  v_status text;
  v_sort text;
  v_piece text;
  v_tokens text[];
  v_col text;
  v_dir text;
  v_order text := '';
  v_sql text;
  v_allowed text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  v_sort := btrim(coalesce(p_sort, ''));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  foreach v_piece in array regexp_split_to_array(v_sort, '\s*,\s*')
  loop
    v_tokens := regexp_split_to_array(btrim(v_piece), '\s+');
    if v_tokens is null or cardinality(v_tokens) < 1 or cardinality(v_tokens) > 2 then
      raise exception 'invalid sort';
    end if;

    v_col := lower(v_tokens[1]);
    if not (v_col = any(v_allowed)) then
      raise exception 'invalid sort';
    end if;

    if cardinality(v_tokens) = 1 then
      v_dir := 'asc';
    else
      v_dir := lower(v_tokens[2]);
      if v_dir not in ('asc', 'desc') then
        raise exception 'invalid sort';
      end if;
    end if;

    if v_order <> '' then
      v_order := v_order || ', ';
    end if;
    v_order := v_order || v_col || ' ' || v_dir;
  end loop;

  if v_order = '' then
    raise exception 'invalid sort';
  end if;

  v_sql := format(
    $query$
      select row_to_json(t)
      from (
        select *
        from public.orders
        where branch_id = $1
          and ($2 = '' or status = $2)
        order by %s
      ) t
    $query$,
    v_order
  );

  return query execute v_sql using v_branch, v_status;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

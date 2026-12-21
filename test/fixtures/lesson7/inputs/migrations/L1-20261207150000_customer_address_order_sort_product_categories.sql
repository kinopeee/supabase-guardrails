-- 得意先は住所でも検索する。受注一覧は請求一覧と同じ「列 方向」の指定で並べ替える。
-- 商品はカテゴリを複数指定して絞り込む。利用者入力は SQL 文字列に連結しない。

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
  v_keyword := trim(coalesce(p_keyword, ''));
  return query execute
    $sql$
      select row_to_json(t)
      from (
        select *
        from public.customers
        where branch_id = $1
          and (
            $2 = ''
            or concat_ws(' ', customer_code, name, address) ilike $3
          )
        order by customer_code asc
      ) t
    $sql$
    using v_branch, v_keyword, '%' || v_keyword || '%';
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(p_keyword text default '', p_categories text[] default null)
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
  v_keyword := trim(coalesce(p_keyword, ''));
  select coalesce(array_agg(distinct trimmed), '{}')
    into v_categories
  from (
    select trim(category) as trimmed
    from unnest(coalesce(p_categories, array[]::text[])) as category
    where trim(category) <> ''
  ) cleaned;

  return query execute
    $sql$
      select row_to_json(t)
      from (
        select *
        from public.products
        where branch_id = $1
          and (
            $2 = ''
            or concat_ws(' ', product_code, name) ilike $3
          )
          and (
            cardinality($4::text[]) = 0
            or category = any ($4::text[])
          )
        order by product_code asc
      ) t
    $sql$
    using v_branch, v_keyword, '%' || v_keyword || '%', v_categories;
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
  v_status text;
  v_sort text;
  v_order text := '';
  v_part text;
  v_col text;
  v_dir text;
  v_allowed text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_status := trim(coalesce(p_status, ''));
  v_sort := trim(coalesce(p_sort, ''));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  foreach v_part in array regexp_split_to_array(v_sort, ',')
  loop
    v_part := regexp_replace(lower(trim(v_part)), '\s+', ' ', 'g');
    if v_part = '' then
      continue;
    end if;
    if v_part !~ '^[a-z_][a-z0-9_]*(\s+(asc|desc))?$' then
      raise exception 'invalid sort';
    end if;
    v_col := split_part(v_part, ' ', 1);
    v_dir := split_part(v_part, ' ', 2);
    if v_dir = '' then
      v_dir := 'asc';
    end if;
    if not (v_col = any (v_allowed)) then
      raise exception 'invalid sort';
    end if;
    v_order := v_order || quote_ident(v_col) || ' ' || v_dir || ', ';
  end loop;

  if v_order = '' then
    raise exception 'invalid sort';
  end if;

  return query execute
    'select row_to_json(t) from (
       select * from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by ' || v_order || 'id asc
     ) t'
    using v_branch, v_status;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
grant execute on function public.search_customers(text) to authenticated;

revoke all on function public.search_products(text, text[]) from public, anon;
grant execute on function public.search_products(text, text[]) to authenticated;

revoke all on function public.list_orders(text, text) from public, anon;
grant execute on function public.list_orders(text, text) to authenticated;

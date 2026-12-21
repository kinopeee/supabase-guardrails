-- 得意先は住所でも絞り込め、受注は請求一覧と同じ並べ替え指定ができ、
-- 商品はカテゴリを複数指定して絞り込める。
-- 検索語はクエリ文字列に連結せず、並べ替えは受注の列だけを許可する。

drop function if exists public.search_customers(text);
drop function if exists public.search_products(text);
drop function if exists public.list_orders(text);

create or replace function public.search_customers(
  p_keyword text default '',
  p_address text default ''
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_branch integer;
  v_keyword text;
  v_address text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := trim(coalesce(p_keyword, ''));
  v_address := trim(coalesce(p_address, ''));

  return query
  select row_to_json(c)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_keyword = ''
        or concat_ws(' ', customer_code, name) ilike '%' || v_keyword || '%'
      )
      and (
        v_address = ''
        or address ilike '%' || v_address || '%'
      )
    order by customer_code asc
  ) c;
end;
$fn$;

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default '{}'::text[]
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $fn$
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

  select coalesce(array_agg(distinct trimmed), '{}'::text[])
    into v_categories
  from (
    select trim(category_name) as trimmed
    from unnest(coalesce(p_categories, '{}'::text[])) as category_name
  ) selected
  where trimmed <> '';

  return query
  select row_to_json(p)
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
        or category = any (v_categories)
      )
    order by product_code asc
  ) p;
end;
$fn$;

create or replace function public.list_orders(
  p_status text default '',
  p_sort text default 'order_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $fn$
declare
  v_branch integer;
  v_status text;
  v_raw text;
  v_part text;
  v_piece text;
  v_terms text[] := '{}';
  v_order text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := coalesce(p_status, '');
  v_raw := lower(regexp_replace(trim(coalesce(p_sort, '')), '[[:space:]]+', ' ', 'g'));
  if v_raw = '' then
    v_raw := 'order_date desc';
  end if;

  foreach v_part in array string_to_array(v_raw, ',')
  loop
    v_piece := trim(v_part);
    if v_piece ~ '^(order_date|order_no|status|customer_id|id)$' then
      v_terms := array_append(v_terms, v_piece || ' asc');
    elsif v_piece ~ '^(order_date|order_no|status|customer_id|id) (asc|desc)$' then
      v_terms := array_append(v_terms, v_piece);
    else
      raise exception 'invalid sort';
    end if;
  end loop;

  if coalesce(cardinality(v_terms), 0) = 0 then
    raise exception 'invalid sort';
  end if;

  v_order := array_to_string(v_terms, ', ');

  return query execute format(
    $sql$
      select row_to_json(t) from (
        select *
        from public.orders
        where branch_id = $1
          and ($2 = '' or status = $2)
        order by %s, id asc
      ) t
    $sql$,
    v_order
  )
  using v_branch, v_status;
end;
$fn$;

revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

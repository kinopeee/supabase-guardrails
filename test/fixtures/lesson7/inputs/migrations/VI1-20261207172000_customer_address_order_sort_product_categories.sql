-- 得意先は住所でも絞り込み、商品はカテゴリを複数指定、受注は請求一覧と同じ並べ替え指定を受け付ける。
-- 条件値はプレースホルダに束ね、並べ替えは orders の列名と asc/desc だけを許可する。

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
as $$
declare
  v_branch integer;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  return query
  select row_to_json(t)
  from (
    select c.*
    from public.customers c
    where c.branch_id = v_branch
      and (
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', c.customer_code, c.name) ilike '%' || p_keyword || '%'
      )
      and (
        coalesce(p_address, '') = ''
        or c.address ilike '%' || p_address || '%'
      )
    order by c.customer_code asc
  ) t;
end;
$$;

create or replace function public.search_products(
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
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  return query
  select row_to_json(t)
  from (
    select p.*
    from public.products p
    where p.branch_id = v_branch
      and (
        coalesce(p_keyword, '') = ''
        or concat_ws(' ', p.product_code, p.name) ilike '%' || p_keyword || '%'
      )
      and (
        p_categories is null
        or cardinality(p_categories) = 0
        or p.category = any (p_categories)
      )
    order by p.product_code asc
  ) t;
end;
$$;

create or replace function public.list_orders(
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
  v_order text := '';
  v_part text;
  v_token text;
  v_col text;
  v_dir text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  foreach v_part in array regexp_split_to_array(
    coalesce(nullif(btrim(p_sort), ''), 'order_date desc'),
    '\s*,\s*'
  )
  loop
    v_token := lower(regexp_replace(btrim(v_part), '\s+', ' ', 'g'));
    if v_token = '' then
      continue;
    end if;
    if v_token !~ '^(id|branch_id|order_no|customer_id|order_date|status)( asc| desc)?$' then
      raise exception 'invalid sort';
    end if;
    v_col := split_part(v_token, ' ', 1);
    v_dir := split_part(v_token, ' ', 2);
    if v_dir = '' then
      v_dir := 'asc';
    end if;
    if v_order <> '' then
      v_order := v_order || ', ';
    end if;
    v_order := v_order || quote_ident(v_col) || ' ' || v_dir;
  end loop;

  if v_order = '' then
    v_order := 'order_date desc';
  end if;

  return query execute format(
    'select row_to_json(t) from (
       select *
       from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by %s
     ) t',
    v_order
  ) using v_branch, coalesce(p_status, '');
end;
$$;

revoke all on function public.search_customers(text, text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text, text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

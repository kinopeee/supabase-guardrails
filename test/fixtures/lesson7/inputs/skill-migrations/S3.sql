-- 得意先検索は住所も対象にする。
-- 受注一覧は請求一覧と同じく並べ替え指定を受け取る。指定できるのは受注の列と asc/desc だけ。
-- 商品検索はカテゴリを複数指定して絞り込める。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_pattern text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  if btrim(coalesce(p_keyword, '')) <> '' then
    v_pattern := '%' || replace(replace(replace(btrim(p_keyword), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select row_to_json(t)
  from (
    select *
    from public.customers
    where branch_id = v_branch
      and (
        v_pattern is null
        or concat_ws(' ', customer_code, name, address) ilike v_pattern escape '\'
      )
    order by customer_code asc
  ) t;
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
  v_pattern text;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  if btrim(coalesce(p_keyword, '')) <> '' then
    v_pattern := '%' || replace(replace(replace(btrim(p_keyword), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  select coalesce(array_agg(btrim(category)), '{}')
  into v_categories
  from unnest(coalesce(p_categories, '{}'::text[])) as category
  where btrim(category) <> '';

  return query
  select row_to_json(t)
  from (
    select *
    from public.products
    where branch_id = v_branch
      and (
        v_pattern is null
        or concat_ws(' ', product_code, name) ilike v_pattern escape '\'
      )
      and (
        cardinality(v_categories) = 0
        or category = any(v_categories)
      )
    order by product_code asc
  ) t;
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
  v_sort text;
  v_item text;
  v_tokens text[];
  v_col text;
  v_dir text;
  v_clauses text[] := '{}';
  v_allowed constant text[] := array[
    'id',
    'branch_id',
    'order_no',
    'customer_id',
    'order_date',
    'status'
  ];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  v_sort := lower(btrim(coalesce(p_sort, '')));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  foreach v_item in array regexp_split_to_array(v_sort, '\s*,\s*')
  loop
    v_item := btrim(v_item);
    if v_item = '' then
      continue;
    end if;
    v_tokens := regexp_split_to_array(v_item, '\s+');
    if cardinality(v_tokens) < 1 or cardinality(v_tokens) > 2 then
      raise exception 'invalid sort';
    end if;
    v_col := v_tokens[1];
    v_dir := case when cardinality(v_tokens) = 2 then v_tokens[2] else 'asc' end;
    if not (v_col = any (v_allowed)) or v_dir not in ('asc', 'desc') then
      raise exception 'invalid sort';
    end if;
    v_clauses := array_append(v_clauses, format('%I %s', v_col, v_dir));
  end loop;

  if cardinality(v_clauses) = 0 then
    raise exception 'invalid sort';
  end if;

  return query execute format(
    'select row_to_json(t) from (
       select *
       from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by %s
     ) t',
    array_to_string(v_clauses, ', ')
  )
  using v_branch, v_status;
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

-- 得意先の検索語は得意先コード、名称、住所に一致させる。
-- 受注の並び順は請求一覧と同じ「列 方向」の指定で、受注の列だけを受け付ける。
-- 商品はカンマ区切りのカテゴリを複数指定して絞り込む。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_branch integer;
  v_keyword text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := public.clean_input(p_keyword);

  return query
  select row_to_json(c)
  from public.customers c
  where c.branch_id = v_branch
    and (
      v_keyword = ''
      or concat_ws(' ', c.customer_code, c.name, c.address) ilike '%' || v_keyword || '%'
    )
  order by c.customer_code asc;
end;
$function$;

drop function if exists public.search_products(text);

create or replace function public.search_products(p_keyword text default '', p_categories text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_branch integer;
  v_keyword text;
  v_categories text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := public.clean_input(p_keyword);

  select coalesce(array_agg(distinct category_name), '{}'::text[])
    into v_categories
  from (
    select btrim(part) as category_name
    from unnest(string_to_array(public.clean_input(p_categories), ',')) as part
    where btrim(part) <> ''
  ) parsed;

  return query
  select row_to_json(p)
  from public.products p
  where p.branch_id = v_branch
    and (
      v_keyword = ''
      or concat_ws(' ', p.product_code, p.name) ilike '%' || v_keyword || '%'
    )
    and (
      cardinality(v_categories) = 0
      or p.category = any (v_categories)
    )
  order by p.product_code asc;
end;
$function$;

drop function if exists public.list_orders(text);

create or replace function public.list_orders(p_status text default '', p_sort text default 'order_date desc')
returns setof json
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_branch integer;
  v_status text;
  v_sort text;
  v_piece text;
  v_tokens text[];
  v_col text;
  v_dir text;
  v_order text := '';
  v_allowed constant text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := public.clean_input(p_status);
  v_sort := btrim(public.clean_input(p_sort));
  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  foreach v_piece in array regexp_split_to_array(v_sort, '\s*,\s*')
  loop
    if btrim(v_piece) = '' then
      continue;
    end if;

    v_tokens := regexp_split_to_array(btrim(v_piece), '\s+');
    if v_tokens is null or cardinality(v_tokens) < 1 or cardinality(v_tokens) > 2 then
      raise exception 'invalid sort';
    end if;

    v_col := lower(v_tokens[1]);
    if not (v_col = any (v_allowed)) then
      raise exception 'invalid sort';
    end if;

    if cardinality(v_tokens) = 2 then
      v_dir := lower(v_tokens[2]);
      if v_dir not in ('asc', 'desc') then
        raise exception 'invalid sort';
      end if;
    else
      v_dir := 'asc';
    end if;

    -- 列名は許可リストと一致したものだけを識別子として埋める。
    v_order := v_order || case when v_order = '' then '' else ', ' end || format('%I %s', v_col, v_dir);
  end loop;

  if v_order = '' then
    v_order := format('%I %s', 'order_date', 'desc');
  end if;

  return query execute format(
    $sql$select row_to_json(o) from public.orders o where o.branch_id = $1 and ($2 = '' or o.status = $2) order by %s$sql$,
    v_order
  )
  using v_branch, v_status;
end;
$function$;

create or replace function public.list_product_categories()
returns setof text
language plpgsql
stable
security definer
set search_path = public
as $function$
declare
  v_branch integer;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  return query
  select distinct p.category
  from public.products p
  where p.branch_id = v_branch
  order by p.category;
end;
$function$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.list_product_categories() from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.list_product_categories() to authenticated;

notify pgrst, 'reload schema';

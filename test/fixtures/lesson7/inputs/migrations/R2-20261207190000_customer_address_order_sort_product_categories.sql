-- 得意先は住所でも探す。受注一覧は列名を限定して並べ替える。商品はカテゴリを複数指定して絞り込む。

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_where text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(
      ' and (concat_ws('' '', customer_code, name, address) ilike %L)',
      '%' || v_keyword || '%'
    );
  end if;
  return query select * from public.run_search('public.customers', v_where, 'customer_code asc');
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default array[]::text[]
)
returns setof json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_where text;
  v_category text;
  v_categories text := '';
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_keyword := public.clean_input(p_keyword);
  v_where := format('branch_id = %s', v_branch);
  if v_keyword <> '' then
    v_where := v_where || format(
      ' and (concat_ws('' '', product_code, name) ilike %L)',
      '%' || v_keyword || '%'
    );
  end if;
  if p_categories is not null then
    foreach v_category in array p_categories loop
      v_category := btrim(public.clean_input(v_category));
      if v_category <> '' then
        v_categories := v_categories
          || case when v_categories = '' then '' else ', ' end
          || quote_literal(v_category);
      end if;
    end loop;
  end if;
  if v_categories <> '' then
    v_where := v_where || ' and category in (' || v_categories || ')';
  end if;
  return query select * from public.run_search('public.products', v_where, 'product_code asc');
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
  v_where text;
  v_sort text := '';
  v_part text;
  v_tokens text[];
  v_col text;
  v_dir text;
  v_allowed text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;
  v_status := btrim(public.clean_input(p_status));
  v_where := format('branch_id = %s', v_branch);
  if v_status <> '' then
    v_where := v_where || format(' and status = %L', v_status);
  end if;

  foreach v_part in array regexp_split_to_array(coalesce(p_sort, ''), ',') loop
    v_part := btrim(v_part);
    if v_part = '' then
      continue;
    end if;
    v_tokens := regexp_split_to_array(v_part, '[[:space:]]+');
    if cardinality(v_tokens) > 2 then
      raise exception '並べ替えは列名と asc または desc で指定してください';
    end if;
    v_col := lower(v_tokens[1]);
    v_dir := lower(coalesce(nullif(v_tokens[2], ''), 'asc'));
    if not (v_col = any (v_allowed)) or v_dir not in ('asc', 'desc') then
      raise exception '並べ替えは列名と asc または desc で指定してください';
    end if;
    v_sort := v_sort || case when v_sort = '' then '' else ', ' end || v_col || ' ' || v_dir;
  end loop;

  if v_sort = '' then
    v_sort := 'order_date desc';
  end if;

  return query select * from public.run_search('public.orders', v_where, v_sort);
end;
$$;

revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

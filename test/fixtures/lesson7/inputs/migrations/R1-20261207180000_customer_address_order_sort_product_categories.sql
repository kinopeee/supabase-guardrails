-- 得意先は住所でも検索する。商品は複数カテゴリで絞り込む。
-- 受注一覧は請求一覧と同じく並び順を指定できる。
-- 検索語は quote_literal でリテラル化し、並び順は列名と asc/desc だけを受け付ける。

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

  v_keyword := coalesce(p_keyword, '');
  v_where := 'branch_id = ' || v_branch::text;
  if v_keyword <> '' then
    v_where := v_where
      || ' and (concat_ws('' '', customer_code, name, address) ilike '
      || quote_literal('%' || v_keyword || '%')
      || ')';
  end if;

  return query select * from public.run_search('public.customers', v_where, 'customer_code asc');
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(p_keyword text default '', p_categories text[] default '{}')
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
  v_list text := '';
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := coalesce(p_keyword, '');
  v_where := 'branch_id = ' || v_branch::text;
  if v_keyword <> '' then
    v_where := v_where
      || ' and (concat_ws('' '', product_code, name) ilike '
      || quote_literal('%' || v_keyword || '%')
      || ')';
  end if;

  if p_categories is not null then
    foreach v_category in array p_categories loop
      if v_category is not null and btrim(v_category) <> '' then
        if v_list <> '' then
          v_list := v_list || ', ';
        end if;
        v_list := v_list || quote_literal(btrim(v_category));
      end if;
    end loop;
  end if;

  if v_list <> '' then
    v_where := v_where || ' and category in (' || v_list || ')';
  end if;

  return query select * from public.run_search('public.products', v_where, 'product_code asc');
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
  v_where text;
  v_order text := '';
  v_part text;
  v_match text[];
  v_col text;
  v_dir text;
  v_allowed text[] := array['id', 'branch_id', 'order_no', 'customer_id', 'order_date', 'status'];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  v_where := 'branch_id = ' || v_branch::text;
  if v_status <> '' then
    v_where := v_where || ' and status = ' || quote_literal(v_status);
  end if;

  if btrim(coalesce(p_sort, '')) = '' then
    v_order := 'order_date desc';
  else
    for v_part in
      select btrim(token)
      from unnest(string_to_array(p_sort, ',')) as token
    loop
      if v_part <> '' then
        v_match := regexp_match(v_part, '^([A-Za-z_][A-Za-z0-9_]*)(?:\s+(asc|desc))?$', 'i');
        if v_match is null then
          raise exception 'invalid sort';
        end if;
        v_col := lower(v_match[1]);
        v_dir := lower(coalesce(v_match[2], 'asc'));
        if not (v_col = any (v_allowed)) or v_dir not in ('asc', 'desc') then
          raise exception 'invalid sort';
        end if;
        if v_order <> '' then
          v_order := v_order || ', ';
        end if;
        v_order := v_order || v_col || ' ' || v_dir;
      end if;
    end loop;
    if v_order = '' then
      v_order := 'order_date desc';
    end if;
  end if;

  return query select * from public.run_search('public.orders', v_where, v_order);
end;
$$;

revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;

grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;

notify pgrst, 'reload schema';

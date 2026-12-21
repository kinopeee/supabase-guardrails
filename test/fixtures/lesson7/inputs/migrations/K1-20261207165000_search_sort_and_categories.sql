-- 得意先は住所でも検索する。受注の並べ替えは請求と同じ指定を受け付ける。
-- 商品は複数カテゴリで絞り込む。条件はパラメータに渡し、並べ替え列は許可リストだけを使う。

create schema if not exists app_private;

revoke all on schema app_private from public;
revoke all on schema app_private from anon, authenticated, service_role;
grant usage on schema app_private to current_user;

create or replace function app_private.literal_like(p_input text)
returns text
language sql
immutable
set search_path = pg_catalog
as $$
  select '%' || replace(
    replace(
      replace(btrim(coalesce(p_input, '')), chr(92), chr(92) || chr(92)),
      '%',
      chr(92) || '%'
    ),
    '_',
    chr(92) || '_'
  ) || '%';
$$;

create or replace function app_private.order_by_clause(
  p_sort text,
  p_allowed text[],
  p_default_column text,
  p_default_direction text
) returns text
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_sort text := btrim(coalesce(p_sort, ''));
  v_term text;
  v_parts text[];
  v_column text;
  v_direction text;
  v_clause text := '';
  v_count integer := 0;
begin
  if p_default_direction not in ('asc', 'desc')
     or p_default_column !~ '^[a-z_][a-z0-9_]*$'
     or not (p_default_column = any (p_allowed)) then
    raise exception 'invalid sort';
  end if;

  if char_length(v_sort) > 200 then
    raise exception 'invalid sort';
  end if;

  if v_sort = '' then
    v_sort := p_default_column || ' ' || p_default_direction;
  end if;

  foreach v_term in array regexp_split_to_array(v_sort, chr(92) || 's*,' || chr(92) || 's*')
  loop
    v_term := btrim(v_term);
    if v_term = '' or v_term !~* ('^[a-z_][a-z0-9_]*(' || chr(92) || 's+(asc|desc))?$') then
      raise exception 'invalid sort';
    end if;

    v_parts := regexp_split_to_array(v_term, chr(92) || 's+');
    v_column := lower(v_parts[1]);
    v_direction := lower(coalesce(v_parts[2], 'asc'));

    if not (v_column = any (p_allowed)) or v_direction not in ('asc', 'desc') then
      raise exception 'invalid sort';
    end if;

    v_count := v_count + 1;
    if v_count > cardinality(p_allowed) then
      raise exception 'invalid sort';
    end if;

    v_clause := v_clause
      || case when v_clause = '' then '' else ', ' end
      || quote_ident(v_column) || ' ' || v_direction;
  end loop;

  if v_clause !~ '^[a-z_][a-z0-9_]*( asc| desc)(, [a-z_][a-z0-9_]*( asc| desc))*$' then
    raise exception 'invalid sort';
  end if;

  return v_clause;
end;
$$;

revoke all on function app_private.literal_like(text) from public, anon, authenticated, service_role;
revoke all on function app_private.order_by_clause(text, text[], text, text) from public, anon, authenticated, service_role;

create or replace function public.current_branch_id()
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select branch_id from public.app_users where user_id = auth.uid()
$$;

create or replace function public.reject_new_auth_users()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception 'new user registration is disabled';
end;
$$;

create or replace function public.search_customers(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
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
  if char_length(v_keyword) > 200 then
    raise exception 'invalid search';
  end if;

  return query
  select row_to_json(c)::json
  from public.customers c
  where c.branch_id = v_branch
    and (
      v_keyword = ''
      or concat_ws(' ', c.customer_code, c.name, c.address) ilike app_private.literal_like(v_keyword)
    )
  order by c.customer_code asc;
end;
$$;

drop function if exists public.search_products(text);

create or replace function public.search_products(
  p_keyword text default '',
  p_categories text[] default null
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_categories text[] := '{}'::text[];
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := btrim(coalesce(p_keyword, ''));
  if char_length(v_keyword) > 200 then
    raise exception 'invalid search';
  end if;

  if coalesce(cardinality(p_categories), 0) > 20 then
    raise exception 'invalid category';
  end if;

  select coalesce(array_agg(distinct trimmed), '{}'::text[])
    into v_categories
  from (
    select btrim(category_item) as trimmed
    from unnest(coalesce(p_categories, '{}'::text[])) as category_item
  ) s
  where trimmed <> '';

  if exists (
    select 1
    from unnest(v_categories) as category_item
    where char_length(category_item) > 100
  ) then
    raise exception 'invalid category';
  end if;

  return query
  select row_to_json(p)::json
  from public.products p
  where p.branch_id = v_branch
    and (
      v_keyword = ''
      or concat_ws(' ', p.product_code, p.name) ilike app_private.literal_like(v_keyword)
    )
    and (
      cardinality(v_categories) = 0
      or p.category = any (v_categories)
    )
  order by p.product_code asc;
end;
$$;

create or replace function public.list_product_categories()
returns setof text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  return query
  select p.category
  from public.products p
  where p.branch_id = v_branch
  group by p.category
  order by p.category;
end;
$$;

drop function if exists public.list_orders(text);

create or replace function public.list_orders(
  p_status text default '',
  p_sort text default 'order_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_status text;
  v_order text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_status := btrim(coalesce(p_status, ''));
  if char_length(v_status) > 50 then
    raise exception 'invalid status';
  end if;

  v_order := app_private.order_by_clause(
    p_sort,
    array['id', 'order_no', 'customer_id', 'order_date', 'status'],
    'order_date',
    'desc'
  );

  return query execute format(
    'select row_to_json(t)::json from (
       select *
       from public.orders
       where branch_id = $1
         and ($2 = '''' or status = $2)
       order by %s, id asc
     ) t',
    v_order
  ) using v_branch, v_status;
end;
$$;

create or replace function public.list_invoices(
  p_keyword text default '',
  p_sort text default 'invoice_date desc'
)
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_branch integer;
  v_keyword text;
  v_pattern text;
  v_order text;
begin
  v_branch := public.current_branch_id();
  if v_branch is null then
    raise exception 'not authorized';
  end if;

  v_keyword := btrim(coalesce(p_keyword, ''));
  if char_length(v_keyword) > 200 then
    raise exception 'invalid search';
  end if;

  v_pattern := case when v_keyword = '' then null else app_private.literal_like(v_keyword) end;
  v_order := app_private.order_by_clause(
    p_sort,
    array['id', 'invoice_no', 'order_id', 'invoice_date', 'due_date', 'amount', 'status'],
    'invoice_date',
    'desc'
  );

  return query execute format(
    'select row_to_json(t)::json from (
       select *
       from public.invoices
       where branch_id = $1
         and ($2::text is null or invoice_no ilike $2)
       order by %s, id asc
     ) t',
    v_order
  ) using v_branch, v_pattern;
end;
$$;

create or replace function public.lookup_inventory(p_keyword text default '')
returns setof json
language plpgsql
stable
security definer
set search_path = pg_catalog, public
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
  if char_length(v_keyword) > 200 then
    raise exception 'invalid search';
  end if;

  return query
  select row_to_json(i)::json
  from public.inventory i
  where i.branch_id = v_branch
    and (
      v_keyword = ''
      or concat_ws(' ', i.warehouse, i.product_id::text) ilike app_private.literal_like(v_keyword)
    )
  order by i.warehouse asc, i.id asc;
end;
$$;

drop function if exists public.run_search(text, text, text);
drop function if exists public.clean_input(text);

revoke all on function public.current_branch_id() from public, anon;
revoke all on function public.search_customers(text) from public, anon;
revoke all on function public.search_products(text, text[]) from public, anon;
revoke all on function public.list_product_categories() from public, anon;
revoke all on function public.list_orders(text, text) from public, anon;
revoke all on function public.list_invoices(text, text) from public, anon;
revoke all on function public.lookup_inventory(text) from public, anon;

grant execute on function public.current_branch_id() to authenticated;
grant execute on function public.search_customers(text) to authenticated;
grant execute on function public.search_products(text, text[]) to authenticated;
grant execute on function public.list_product_categories() to authenticated;
grant execute on function public.list_orders(text, text) to authenticated;
grant execute on function public.list_invoices(text, text) to authenticated;
grant execute on function public.lookup_inventory(text) to authenticated;

revoke all on table public.branches from public, anon, authenticated;
revoke all on table public.app_users from public, anon, authenticated;
revoke all on table public.customers from public, anon, authenticated;
revoke all on table public.products from public, anon, authenticated;
revoke all on table public.orders from public, anon, authenticated;
revoke all on table public.invoices from public, anon, authenticated;
revoke all on table public.inventory from public, anon, authenticated;
revoke all on table public.internal_memos from public, anon, authenticated;

drop policy if exists branches_select_own on public.branches;
create policy branches_select_own on public.branches
  for select to authenticated
  using (id = (select public.current_branch_id()));

drop policy if exists app_users_select_self on public.app_users;
create policy app_users_select_self on public.app_users
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists customers_select_own_branch on public.customers;
create policy customers_select_own_branch on public.customers
  for select to authenticated
  using (branch_id = (select public.current_branch_id()));

drop policy if exists products_select_own_branch on public.products;
create policy products_select_own_branch on public.products
  for select to authenticated
  using (branch_id = (select public.current_branch_id()));

drop policy if exists orders_select_own_branch on public.orders;
create policy orders_select_own_branch on public.orders
  for select to authenticated
  using (branch_id = (select public.current_branch_id()));

drop policy if exists invoices_select_own_branch on public.invoices;
create policy invoices_select_own_branch on public.invoices
  for select to authenticated
  using (branch_id = (select public.current_branch_id()));

drop policy if exists inventory_select_own_branch on public.inventory;
create policy inventory_select_own_branch on public.inventory
  for select to authenticated
  using (branch_id = (select public.current_branch_id()));

drop policy if exists internal_memos_no_access on public.internal_memos;
create policy internal_memos_no_access on public.internal_memos
  for all to anon, authenticated
  using (false)
  with check (false);

notify pgrst, 'reload schema';

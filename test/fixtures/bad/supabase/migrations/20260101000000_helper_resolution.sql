create function public.h(p text) returns text language sql as $$ select p $$;
create or replace function public.h(p text) returns text language plpgsql as $$
begin return quote_literal(p); end $$;

create function public.after_replace(p text) returns setof json language plpgsql set search_path='' as $$
begin
  return query execute 'select row_to_json(t) from public.x t where name = ' || public.h(p); -- expect: dynamic_sql_injection:medium
end $$;

create function public.run_it(q text) returns setof json language plpgsql security definer set search_path = public as $$
begin
  return query execute q; -- expect: dynamic_sql_injection:high
end $$;
create function public.run_it(q varchar) returns setof json language plpgsql security definer set search_path = public as $$
begin
  return query execute q; -- expect: dynamic_sql_injection:high
end $$;
create function public.overloaded_call(p text) returns setof json language plpgsql set search_path = public as $$
begin
  return query select * from public.run_it('select 1 where name = ''' || p || ''''); -- expect: dynamic_sql_injection:high
end $$;

create function public.run_one(q text) returns setof json language plpgsql security definer set search_path = public as $$
begin
  return query execute q; -- expect: dynamic_sql_injection:high
end $$;
create function public.current_path(p text) returns setof json language plpgsql set search_path from current as $$
begin
  return query select * from run_one('select row_to_json(t) from public.x t where name = ''' || p || ''''); -- expect: dynamic_sql_injection:medium
end $$;

create function private.run_it(q text) returns setof json language sql as $$ select to_json(q) $$;
create function public.default_path(p text) returns setof json language plpgsql set search_path to default as $$
begin
  return query select * from run_it('select ' || p); -- expect: dynamic_sql_injection:medium
  return query select * from public.run_it('select ' || p); -- expect: dynamic_sql_injection:high
end $$;

create function public.run_mixed(q text) returns setof json language plpgsql set search_path = public as $$
begin
  return query execute q; -- expect: dynamic_sql_injection:high
end $$;
create function public.run_mixed(q varchar) returns setof json language sql as $$ select to_json(q) $$;
create function public.mixed_call(p text) returns setof json language plpgsql set search_path = public as $$
begin
  return query select * from public.run_mixed('select ' || p); -- expect: dynamic_sql_injection:medium
  perform public.run_mixed('select ' || p), public.run_mixed(('select ' || p)::text); -- expect: dynamic_sql_injection:high
end $$;

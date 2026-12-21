-- The later SQL definitions replace both PL/pgSQL executors.
create or replace function public.h(p text) returns text language sql as $$ select quote_literal(p) $$;
create or replace function public.run_it(q text) returns setof json language sql as $$ select to_json(q) $$;
create function public.run_it(q varchar) returns setof json language sql as $$ select to_json(q) $$;

create function public.f(p text) returns setof json language plpgsql set search_path from current as $$
begin
  return query execute 'select row_to_json(t) from public.x t where name = ' || public.h(p);
  return query select * from run_it('select ' || p);
end $$;

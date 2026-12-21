create function public.h(p text) returns text language plpgsql as $$
begin execute p; return p; end $$;
create function public.run_it(q text) returns setof json language plpgsql as $$
begin return query execute q; end $$;

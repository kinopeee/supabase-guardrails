-- Runs as the function owner (admin) and does not pin search_path.
create or replace function public.get_user_count() -- expect: function_search_path_mutable:medium
returns bigint
language sql
security definer
as $$
  select count(*) from auth.users;
$$;

-- Publishes every user's email address through the API.
create view public.user_emails as select id, email from auth.users; -- expect: auth_users_exposed:high

-- notes has RLS, but this view runs with the owner's rights and bypasses it.
create view public.notes_feed as select id, title, body from public.notes; -- expect: security_definer_view:high

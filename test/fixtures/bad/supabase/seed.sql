-- Seed files only run on local resets, so destructive statements are expected here.
truncate public.todos;
delete from public.notes;
insert into public.todos (user_id, task) values ('00000000-0000-0000-0000-000000000000', 'Try supabase-guardrails');

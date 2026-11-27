-- A database webhook that calls an Edge Function with the service_role key pasted in.
create or replace function public.notify_new_todo()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://fixtureprojectref000.supabase.co/functions/v1/new-todo',
    headers := jsonb_build_object('Authorization', 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZpeHR1cmVwcm9qZWN0cmVmMDAwIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwfQ.FAKEsignatureFORtestsONLYnotAREALkey0000000'), -- expect: service_role_key_exposed:high
    body := to_jsonb(new)
  );
  return new;
end;
$$;

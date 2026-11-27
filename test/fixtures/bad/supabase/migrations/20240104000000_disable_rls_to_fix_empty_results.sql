create table public.messages (
  id bigint generated always as identity primary key,
  sender_id uuid not null references auth.users (id),
  content text not null
);
alter table public.messages enable row level security;

-- The classic "my query returns nothing" fix suggested by an AI. It exposes every message.
alter table public.messages disable row level security; -- expect: rls_disabled_in_public:high

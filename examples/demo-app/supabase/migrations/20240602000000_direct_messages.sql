create table public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
alter table public.direct_messages enable row level security;

create index direct_messages_recipient_id_created_at_idx on public.direct_messages (recipient_id, created_at desc);
create index direct_messages_sender_id_idx on public.direct_messages (sender_id);

grant select, insert on public.direct_messages to authenticated;

create policy "Users can read messages they sent or received" on public.direct_messages
  for select to authenticated
  using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
create policy "Users can send messages as themselves" on public.direct_messages
  for insert to authenticated
  with check ((select auth.uid()) = sender_id);

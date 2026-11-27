create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  message text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.notifications enable row level security;

create policy "Users can create notifications for themselves" on public.notifications
  for insert to authenticated with check ((select auth.uid()) = user_id);

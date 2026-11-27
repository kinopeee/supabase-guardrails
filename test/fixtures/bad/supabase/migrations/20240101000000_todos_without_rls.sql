-- What an AI agent often writes for "add a todo list to my app".
-- The table is in the public schema, so the Supabase API serves it, and RLS is never enabled.
create table public.todos ( -- expect: rls_disabled_in_public:high
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id),
  task text not null,
  is_done boolean not null default false,
  inserted_at timestamptz not null default now()
);

-- Unqualified names live in public too.
create table invoices ( -- expect: rls_disabled_in_public:high
  id bigint generated always as identity primary key,
  customer_email text not null,
  amount_cents integer not null
);

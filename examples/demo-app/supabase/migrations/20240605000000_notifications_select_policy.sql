grant select on public.notifications to authenticated;

create index if not exists notifications_user_id_created_at_idx
  on public.notifications (user_id, created_at desc);

create policy "Users can read their own notifications" on public.notifications
  for select to authenticated
  using ((select auth.uid()) = user_id);

begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(39);

-- Only fixture setup runs as postgres. Every access assertion uses an API role.
insert into auth.users (id, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000001', '{"name":"Alice"}'),
  ('00000000-0000-0000-0000-000000000002', '{"name":"Bob"}'),
  ('00000000-0000-0000-0000-000000000003', '{"name":"Carol"}');
insert into public.notifications (user_id, message) values
  ('00000000-0000-0000-0000-000000000001', 'Alice private notification'),
  ('00000000-0000-0000-0000-000000000002', 'Bob private notification');
insert into public.direct_messages (id, sender_id, recipient_id, body) values
  ('10000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000002', 'Private Alice-to-Bob message');
insert into public.posts (author_id, title) values
  ('00000000-0000-0000-0000-000000000001', 'Alice post'),
  ('00000000-0000-0000-0000-000000000002', 'Bob post');
insert into public.comments (post_id, author_id, body)
select id, '00000000-0000-0000-0000-000000000002'::uuid, 'Bob comment'
from public.posts where title = 'Bob post';

set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select is(current_user::text, 'authenticated', 'Access tests do not run as postgres');
select ok(
  not (select rolsuper or rolbypassrls from pg_roles where rolname = current_user),
  'The test role cannot bypass RLS'
);
select is(auth.uid(), '00000000-0000-0000-0000-000000000001'::uuid, 'Alice identity is active');

select is((select count(*) from public.notifications), 1::bigint, 'Alice sees her own notification');
select is((select count(*) from public.notifications where user_id <> auth.uid()), 0::bigint,
  'Alice cannot read another user notification');
select lives_ok(
  $$insert into public.notifications (user_id, message) values (auth.uid(), 'New Alice notification')$$,
  'Alice can create her own notification'
);
select throws_ok(
  $$insert into public.notifications (user_id, message)
    values ('00000000-0000-0000-0000-000000000002', 'Forged notification')$$,
  '42501', null, 'Alice cannot create a notification for Bob'
);
with changed as (
  update public.notifications set message = 'Tampered'
  where user_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from changed), 0::bigint, 'Alice cannot update Bob notification');
with removed as (
  delete from public.notifications where user_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from removed), 0::bigint, 'Alice cannot delete Bob notification');

select is((select count(*) from public.direct_messages), 1::bigint, 'Sender can read their message');
select lives_ok(
  $$insert into public.direct_messages (sender_id, recipient_id, body)
    values (auth.uid(), '00000000-0000-0000-0000-000000000003', 'Alice to Carol')$$,
  'Alice can send a message as herself'
);
select throws_ok(
  $$insert into public.direct_messages (sender_id, recipient_id, body)
    values ('00000000-0000-0000-0000-000000000002', auth.uid(), 'Forged sender')$$,
  '42501', null, 'Alice cannot impersonate Bob as sender'
);

-- Posts/comments are intentionally public. Their writes must still be owner-only.
select lives_ok(
  $$insert into public.posts (author_id, title) values (auth.uid(), 'Alice created post')$$,
  'Alice can create her own post'
);
delete from public.posts where author_id = auth.uid() and title = 'Alice created post';
select is((select count(*) from public.posts where title = 'Bob post'), 1::bigint,
  'Alice can read Bob public post');
with changed as (
  update public.posts set body = 'Alice edit' where author_id = auth.uid() returning id
)
select is((select count(*) from changed), 1::bigint, 'Alice can update her own post');
with changed as (
  update public.posts set body = 'Tampered'
  where author_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from changed), 0::bigint, 'Alice cannot update Bob post');
with removed as (
  delete from public.posts where author_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from removed), 0::bigint, 'Alice cannot delete Bob post');
select throws_ok(
  $$update public.posts set author_id = '00000000-0000-0000-0000-000000000002'
    where author_id = auth.uid()$$,
  '42501', null, 'Alice cannot transfer her post to Bob'
);
select throws_ok(
  $$insert into public.posts (author_id, title)
    values ('00000000-0000-0000-0000-000000000002', 'Forged post')$$,
  '42501', null, 'Alice cannot create a post as Bob'
);
with changed as (
  update public.comments set body = 'Tampered'
  where author_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from changed), 0::bigint, 'Alice cannot update Bob comment');
with changed as (
  update public.profiles set display_name = 'Tampered'
  where id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from changed), 0::bigint, 'Alice cannot update Bob profile');
with removed as (
  delete from public.posts where author_id = auth.uid() returning id
)
select is((select count(*) from removed), 1::bigint, 'Alice can delete her own post');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select is((select count(*) from public.notifications), 1::bigint, 'Bob sees only his own notification');
select is((select message from public.notifications), 'Bob private notification',
  'Bob notification was neither modified nor deleted');
select is((select count(*) from public.direct_messages), 1::bigint, 'Recipient can read their message');
select is((select count(*) from public.posts where title = 'Bob post' and body is null), 1::bigint,
  'Bob post was neither modified nor deleted');
select is((select body from public.comments where author_id = auth.uid()), 'Bob comment',
  'Bob comment was not modified');
with changed as (
  update public.comments set body = 'Bob edit' where author_id = auth.uid() returning id
)
select is((select count(*) from changed), 1::bigint, 'Bob can update his own comment');
with changed as (
  update public.profiles set display_name = 'Bob edit' where id = auth.uid() returning id
)
select is((select count(*) from changed), 1::bigint, 'Bob can update his own profile');

select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select is((select count(*) from public.notifications), 0::bigint, 'Carol sees no other user notifications');
select is(
  (select count(*) from public.direct_messages where id = '10000000-0000-0000-0000-000000000001'),
  0::bigint, 'A third user cannot read the Alice-to-Bob message'
);
select is((select count(*) from public.direct_messages), 1::bigint, 'Carol can still read her own received message');

set local role anon;
select set_config('request.jwt.claim.sub', '', true);
select is(auth.uid(), null::uuid, 'Anonymous identity has no leftover user ID');
select is((select count(*) from public.notifications), 0::bigint, 'Anonymous visitors cannot read notifications');
select is((select count(*) from public.direct_messages), 0::bigint, 'Anonymous visitors cannot read messages');
select is((select count(*) from public.posts), 1::bigint, 'Anonymous visitors can read the public feed');
select throws_ok(
  $$insert into public.posts (author_id, title)
    values ('00000000-0000-0000-0000-000000000002', 'Anonymous forged post')$$,
  '42501', null, 'Anonymous visitors cannot create posts'
);
with changed as (
  update public.posts set body = 'Tampered'
  where author_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from changed), 0::bigint, 'Anonymous visitors cannot update posts');
with removed as (
  delete from public.posts where author_id = '00000000-0000-0000-0000-000000000002' returning id
)
select is((select count(*) from removed), 0::bigint, 'Anonymous visitors cannot delete posts');

select * from finish();
rollback;

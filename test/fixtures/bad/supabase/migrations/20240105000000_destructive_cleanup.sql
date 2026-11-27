-- "Clean up the schema" written by an agent. Every statement here loses data.
drop table public.legacy_orders; -- expect: drop_table:high
drop table if exists public.audit_log cascade; -- expect: drop_table:high
alter table public.profiles drop column email; -- expect: drop_column:high
truncate public.todos; -- expect: truncate:high
delete from public.notes; -- expect: delete_without_where:high
update public.todos set is_done = true; -- expect: update_without_where:medium
drop schema analytics cascade; -- expect: drop_schema:high

-- An ignore comment with a reason is honored (and listed in CI summaries for review).
-- guardrails-ignore drop_table: legacy_orders_v0 was replaced by orders_v2; data migrated in 20231201
drop table public.legacy_orders_v0;

-- An ignore comment without a reason is not accepted.
-- guardrails-ignore truncate
truncate public.sessions; -- expect: truncate:high

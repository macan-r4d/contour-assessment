-- Retention for the audit trail.
--
-- `consultation_events` only ever grows: every booking, edit, reschedule and
-- cancellation adds a row, nothing removes one, and the table has no natural
-- ceiling. An audit trail with no retention policy is a table that is fine for
-- a year and a problem in five.
--
-- The policy deletes a consultation's history **in whole or not at all**.
-- Pruning by individual event age would leave records showing a cancellation
-- with no booking before it — worse than having no history, because it reads
-- as though the earlier events never happened. Instead, a consultation is
-- eligible only once *all* of its activity has aged out, and then everything
-- goes together.

create or replace function public.prune_consultation_events(
    p_retain_days integer default 365
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted integer;
begin
    if p_retain_days < 30 then
        -- A guard against a typo turning a retention policy into a wipe.
        raise exception 'Refusing to retain less than 30 days of audit history (asked for %)', p_retain_days
            using errcode = 'invalid_parameter_value';
    end if;

    -- `security definer` means this runs as the function's owner (postgres),
    -- which is what the append-only trigger exempts. Nothing reachable over
    -- the Data API can delete these rows.
    delete from public.consultation_events
    where consultation_id in (
        select consultation_id
        from public.consultation_events
        group by consultation_id
        having max(created_at) < now() - make_interval(days => p_retain_days)
    );

    get diagnostics v_deleted = row_count;

    return v_deleted;
end;
$$;

comment on function public.prune_consultation_events(integer) is
    'Deletes the audit trail of consultations with no activity in the retention window. All-or-nothing per consultation.';

-- Operators only. An admin is read-only and a student has no business here.
revoke execute on function public.prune_consultation_events(integer) from public, anon, authenticated;
grant execute on function public.prune_consultation_events(integer) to service_role;

-- ---------------------------------------------------------------------------
-- Scheduling
-- ---------------------------------------------------------------------------

-- A retention policy nobody runs is a comment. pg_cron runs inside the
-- database, so it needs no deployment of ours and cannot drift out of step
-- with the schema it maintains.
create extension if not exists pg_cron;

do $$
begin
    -- Idempotent: a re-run of this migration must not stack duplicate jobs.
    if exists (select 1 from cron.job where jobname = 'prune-consultation-events') then
        perform cron.unschedule('prune-consultation-events');
    end if;

    -- 03:15 UTC daily — off the hour, because every scheduler in the world
    -- fires on it.
    perform cron.schedule(
        'prune-consultation-events',
        '15 3 * * *',
        $job$ select public.prune_consultation_events(365); $job$
    );
end;
$$;

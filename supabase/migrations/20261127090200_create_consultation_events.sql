-- Audit trail.
--
-- `consultations.updated_at` says a row changed. It does not say what changed,
-- who changed it, or what the value used to be — so "this was moved twice and
-- then cancelled" is not answerable from the consultations table alone. This
-- records each transition as its own immutable row.
--
-- Written by a trigger rather than by the service layer, for two reasons:
-- a writer that goes straight to the Data API is recorded too, and the event
-- is written inside the same transaction as the change it describes, so the
-- two cannot come apart.

create type public.consultation_event_type as enum (
    'booked',
    'details_updated',
    'rescheduled',
    'completed',
    'reopened',
    'cancelled'
);

create table public.consultation_events (
    id uuid primary key default gen_random_uuid(),
    consultation_id uuid not null references public.consultations (id) on delete cascade,

    -- Null when the change came from a migration, the seed, or the
    -- service-role key — i.e. there was no authenticated user to attribute it
    -- to. Not a foreign key failure: an event outlives the account that caused
    -- it, so the reference is kept but nulled if the profile goes.
    actor_id uuid references public.profiles (id) on delete set null,

    event public.consultation_event_type not null,

    -- Event-specific detail: the old and new times for a reschedule, the
    -- fields touched by an edit. Deliberately small and deliberately not a
    -- full row copy — this is a history of *changes*, not a shadow table.
    data jsonb not null default '{}'::jsonb,

    created_at timestamptz not null default now()
);

comment on table public.consultation_events is
    'Append-only history of changes to a consultation. Written only by record_consultation_event().';

-- The only query: one consultation''s history, newest first.
create index consultation_events_consultation_id_created_at_idx
    on public.consultation_events (consultation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- The recorder
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER because the table grants INSERT to nobody: the trigger is
-- the only writer there is, which is what makes "append-only" true rather than
-- merely intended.
create or replace function public.record_consultation_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_event public.consultation_event_type;
    v_data jsonb := '{}'::jsonb;
begin
    if tg_op = 'INSERT' then
        v_event := 'booked';
        v_data := jsonb_build_object('scheduled_at', new.scheduled_at);
    else
        -- Checked in priority order. The service never changes the status and
        -- the time in one statement, so at most one of these is interesting;
        -- the order decides which wins if some other writer ever does both.
        if new.status is distinct from old.status then
            v_event := case new.status
                when 'completed' then 'completed'::public.consultation_event_type
                when 'cancelled' then 'cancelled'::public.consultation_event_type
                else 'reopened'::public.consultation_event_type
            end;
            v_data := jsonb_build_object('from', old.status, 'to', new.status);

        elsif new.scheduled_at is distinct from old.scheduled_at then
            v_event := 'rescheduled';
            v_data := jsonb_build_object(
                'from', old.scheduled_at,
                'to', new.scheduled_at
            );

        elsif (new.first_name, new.last_name, new.reason)
              is distinct from (old.first_name, old.last_name, old.reason) then
            v_event := 'details_updated';
            v_data := jsonb_strip_nulls(jsonb_build_object(
                'first_name', case when new.first_name is distinct from old.first_name
                    then jsonb_build_object('from', old.first_name, 'to', new.first_name) end,
                'last_name', case when new.last_name is distinct from old.last_name
                    then jsonb_build_object('from', old.last_name, 'to', new.last_name) end,
                'reason', case when new.reason is distinct from old.reason
                    then jsonb_build_object('from', old.reason, 'to', new.reason) end
            ));

        else
            -- Nothing worth recording: an UPDATE that touched only updated_at.
            return new;
        end if;
    end if;

    insert into public.consultation_events (consultation_id, actor_id, event, data)
    values (new.id, (select auth.uid()), v_event, v_data);

    return new;
end;
$$;

create trigger consultations_record_event
    after insert or update on public.consultations
    for each row execute function public.record_consultation_event();

-- ---------------------------------------------------------------------------
-- Append-only
-- ---------------------------------------------------------------------------

-- Belt and braces alongside the absent grants: a trigger that refuses to let
-- history be rewritten through the application, including by a future
-- migration that grants UPDATE by mistake.
--
-- The privileged roles are exempt, and must be. Deleting an account cascades
-- `auth.users → profiles → consultations → consultation_events`, and nulls
-- `actor_id` on the way through — all of which this trigger sees as rewriting
-- history. Without the exemption, erasing a user would be impossible, which
-- turns an audit trail into a reason the system cannot honour a deletion
-- request. Those roles are the database owner and GoTrue, neither of which is
-- reachable from a browser; `authenticated`, `anon` and `service_role` are
-- all still refused.
create or replace function public.reject_consultation_event_rewrite()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin') then
        return null;
    end if;

    raise exception 'consultation_events is append-only'
        using errcode = 'insufficient_privilege';
end;
$$;

create trigger consultation_events_append_only
    before update or delete on public.consultation_events
    for each statement execute function public.reject_consultation_event_rewrite();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.consultation_events enable row level security;

-- Visibility follows the consultation the event belongs to, rather than being
-- restated: a student sees the history of their own bookings because they can
-- see the booking, and the subquery is itself subject to the policies on
-- `consultations`.
create policy "Readers of a consultation can read its history"
    on public.consultation_events for select
    to authenticated
    using (
        exists (
            select 1
            from public.consultations c
            where c.id = consultation_events.consultation_id
        )
    );

-- No INSERT, UPDATE or DELETE policy, and no write grant: the trigger is the
-- only path in.
grant select on public.consultation_events to authenticated;

-- Consultations.
--
-- One row per booking. `status` is the single source of truth for where a
-- consultation stands; `completed_at` / `cancelled_at` record *when* it got
-- there and are kept in step with `status` by check constraints, so the two
-- can never disagree no matter which client wrote the row.

create type public.consultation_status as enum ('scheduled', 'completed', 'cancelled');

create table public.consultations (
    id uuid primary key default gen_random_uuid(),
    student_id uuid not null references public.profiles (id) on delete cascade,

    -- Captured on the booking form rather than copied from the profile: the
    -- student may be booking on behalf of someone, and the name a consultation
    -- was booked under should not change retroactively when a profile is
    -- edited.
    first_name text not null,
    last_name text not null,
    reason text not null,
    scheduled_at timestamptz not null,

    status public.consultation_status not null default 'scheduled',
    completed_at timestamptz,
    cancelled_at timestamptz,

    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    -- Mirrors of the API-layer validation. The API is the only intended
    -- writer, but the database is the thing that cannot be bypassed.
    constraint consultations_first_name_not_blank check (char_length(btrim(first_name)) between 1 and 100),
    constraint consultations_last_name_not_blank check (char_length(btrim(last_name)) between 1 and 100),
    constraint consultations_reason_length check (char_length(btrim(reason)) between 10 and 1000),

    constraint consultations_completed_at_matches_status check (
        (status = 'completed') = (completed_at is not null)
    ),
    constraint consultations_cancelled_at_matches_status check (
        (status = 'cancelled') = (cancelled_at is not null)
    )
);

comment on table public.consultations is
    'Student consultation bookings. Cancellation is a status change, not a delete — the record is kept.';

-- The student dashboard's only query: this student's consultations, newest
-- appointment first.
create index consultations_student_id_scheduled_at_idx
    on public.consultations (student_id, scheduled_at desc);

-- The admin list: every consultation, newest appointment first.
create index consultations_scheduled_at_idx
    on public.consultations (scheduled_at desc);

-- Status filtering on both lists.
create index consultations_status_idx on public.consultations (status);

create trigger consultations_set_updated_at
    before update on public.consultations
    for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.consultations enable row level security;

create policy "Students can read their own consultations"
    on public.consultations for select
    to authenticated
    using ((select auth.uid()) = student_id);

-- The admin view is read-only by design: admins get SELECT, and the write
-- policies below exclude them explicitly. Their reach is deliberately wider
-- than a student's and narrower in what it permits.
create policy "Admins can read every consultation"
    on public.consultations for select
    to authenticated
    using (public.is_admin());

-- `with check` on INSERT is what stops a student booking a consultation in
-- someone else's name: the row they write must be their own.
--
-- `not is_admin()` is the other half, and it is not redundant. Without it an
-- admin could still insert a row for *themselves*, because they would satisfy
-- `auth.uid() = student_id` like anybody else — and the publishable key is in
-- the browser, so an admin can call the Data API directly and never touch our
-- API layer. The application's rule is that admins read and do not write, so
-- the database has to be where that rule actually lives.
create policy "Students can book their own consultations"
    on public.consultations for insert
    to authenticated
    with check (
        (select auth.uid()) = student_id
        and not public.is_admin()
    );

-- `using` picks the rows they may update, `with check` the rows they may leave
-- behind — both are needed, or an update could reassign a consultation to
-- another student. `not is_admin()` keeps the admin read-only here too.
create policy "Students can manage their own consultations"
    on public.consultations for update
    to authenticated
    using (
        (select auth.uid()) = student_id
        and not public.is_admin()
    )
    with check (
        (select auth.uid()) = student_id
        and not public.is_admin()
    );

-- No DELETE policy for anyone. Cancelling sets `status = 'cancelled'`; the row
-- stays so the history survives, and nothing in the application deletes a
-- consultation.

-- Grants are role-wide and cannot distinguish a student from an admin — both
-- authenticate as `authenticated`. That distinction is the policies' job; the
-- grant only opens the door far enough for them to decide.
grant select, insert, update on public.consultations to authenticated;

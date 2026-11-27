-- Profiles + roles.
--
-- `auth.users` is owned by Supabase and is not in the Data API, so every
-- application-visible fact about a user lives here. The row is created by a
-- trigger on `auth.users` rather than by the application, so a user can never
-- exist without a profile — the API has no code path that needs to cope with
-- a missing one.

create type public.app_role as enum ('student', 'admin');

create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    email text not null,
    first_name text not null default '',
    last_name text not null default '',
    role public.app_role not null default 'student',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),

    constraint profiles_first_name_length check (char_length(first_name) <= 100),
    constraint profiles_last_name_length check (char_length(last_name) <= 100)
);

comment on table public.profiles is
    'Application-visible user record, one per auth.users row. Source of truth for a user''s role.';
comment on column public.profiles.role is
    'RBAC role. Never writable through the Data API — see profiles_prevent_role_change.';

-- ---------------------------------------------------------------------------
-- updated_at
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

comment on function public.set_updated_at() is
    'Generic BEFORE UPDATE trigger: stamps updated_at in the database so no caller can forget to.';

create trigger profiles_set_updated_at
    before update on public.profiles
    for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Role resolution
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER so it can read `profiles` with RLS bypassed. Without that,
-- a policy on `profiles` that calls this function would recurse into itself,
-- and a policy on any other table would be unable to resolve the caller's role
-- at all. `search_path = ''` and fully-qualified names keep a caller from
-- shadowing `profiles` with a table of their own.
create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
    select p.role from public.profiles p where p.id = (select auth.uid());
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select coalesce(public.current_app_role() = 'admin', false);
$$;

comment on function public.is_admin() is
    'True when the current request is made by an admin. Used by RLS policies on every table.';

-- ---------------------------------------------------------------------------
-- Profile creation
-- ---------------------------------------------------------------------------

-- The names come from `raw_user_meta_data`, which is whatever the sign-up
-- request sent. `role` deliberately does NOT: it is client-supplied data, so
-- reading a role from it would let anyone sign up as an admin. New users are
-- always students; promoting one is a privileged operation (see README).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, email, first_name, last_name)
    values (
        new.id,
        new.email,
        left(coalesce(new.raw_user_meta_data ->> 'first_name', ''), 100),
        left(coalesce(new.raw_user_meta_data ->> 'last_name', ''), 100)
    )
    on conflict (id) do nothing;

    return new;
end;
$$;

create trigger on_auth_user_created
    after insert on auth.users
    for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Privilege escalation guard
-- ---------------------------------------------------------------------------

-- The UPDATE policy below lets a user edit their own profile, which is how
-- they change their name. A row-level policy cannot restrict *which columns*
-- an update touches, so without this trigger "edit your own profile" would
-- also mean "make yourself an admin" — one PATCH away.
--
-- Guarded by `current_user` rather than a policy: PostgREST runs requests as
-- `anon`/`authenticated`, so anything arriving over HTTP is blocked, while
-- migrations and the service-role key (both trusted, server-side only) can
-- still assign roles.
create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
    if new.role is distinct from old.role
        and current_user not in ('postgres', 'supabase_admin', 'service_role')
    then
        raise exception 'profiles.role cannot be changed through the Data API'
            using errcode = 'insufficient_privilege';
    end if;

    return new;
end;
$$;

create trigger profiles_prevent_role_change
    before update on public.profiles
    for each row execute function public.prevent_profile_role_change();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
    on public.profiles for select
    to authenticated
    using ((select auth.uid()) = id);

create policy "Admins can read every profile"
    on public.profiles for select
    to authenticated
    using (public.is_admin());

create policy "Users can update their own profile"
    on public.profiles for update
    to authenticated
    using ((select auth.uid()) = id)
    with check ((select auth.uid()) = id);

-- No INSERT policy: profiles are created by on_auth_user_created, never by a
-- client. No DELETE policy: they go with the auth.users row they belong to.

grant select, update on public.profiles to authenticated;

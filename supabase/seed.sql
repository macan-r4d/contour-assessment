-- Local development seed. Run automatically by `supabase db reset`.
--
-- Creates one admin and two students so role separation and per-student
-- isolation can both be seen without clicking through sign-up three times.
-- Every account uses the password `Password123!`.
--
-- Writing directly into `auth.users` is only acceptable because this file never
-- runs anywhere but a local stack. In a real environment accounts are created
-- through Supabase Auth, and the admin role is assigned by the privileged
-- script described in the README.

set search_path = public, extensions;

-- Profile rows are created by the on_auth_user_created trigger, so this file
-- only has to insert the auth users and then promote the admin.
with seeded (id, email, first_name, last_name) as (
    values
        ('11111111-1111-4111-8111-111111111111'::uuid, 'admin@contour.test',    'Avery',  'Admin'),
        ('22222222-2222-4222-8222-222222222222'::uuid, 'student@contour.test',  'Jordan', 'Blake'),
        ('33333333-3333-4333-8333-333333333333'::uuid, 'student2@contour.test', 'Priya',  'Nair')
),
users as (
    insert into auth.users (
        instance_id,
        id,
        aud,
        role,
        email,
        encrypted_password,
        email_confirmed_at,
        last_sign_in_at,
        raw_app_meta_data,
        raw_user_meta_data,
        created_at,
        updated_at,
        confirmation_token,
        email_change,
        email_change_token_new,
        recovery_token
    )
    select
        '00000000-0000-0000-0000-000000000000',
        s.id,
        'authenticated',
        'authenticated',
        s.email,
        extensions.crypt('Password123!', extensions.gen_salt('bf')),
        now(),
        now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('first_name', s.first_name, 'last_name', s.last_name),
        now(),
        now(),
        '',
        '',
        '',
        ''
    from seeded s
    returning id, email
)
-- Email/password sign-in needs a matching identity row; without it the user
-- exists but GoTrue will not authenticate them.
insert into auth.identities (
    id,
    user_id,
    provider_id,
    identity_data,
    provider,
    last_sign_in_at,
    created_at,
    updated_at
)
select
    gen_random_uuid(),
    u.id,
    u.id::text,
    jsonb_build_object(
        'sub', u.id::text,
        'email', u.email,
        'email_verified', true,
        'phone_verified', false
    ),
    'email',
    now(),
    now(),
    now()
from users u;

-- Runs as `postgres`, which prevent_profile_role_change allows. The same
-- statement over the Data API is refused.
update public.profiles
set role = 'admin'
where id = '11111111-1111-4111-8111-111111111111';

-- ---------------------------------------------------------------------------
-- Consultations
-- ---------------------------------------------------------------------------

insert into public.consultations (
    student_id, first_name, last_name, reason, scheduled_at, status, completed_at, cancelled_at
)
values
    -- Jordan: a spread across all three states.
    ('22222222-2222-4222-8222-222222222222', 'Jordan', 'Blake',
     'Course selection advice for next semester', now() + interval '2 days',  'scheduled', null, null),
    ('22222222-2222-4222-8222-222222222222', 'Jordan', 'Blake',
     'Help preparing for the final assessment',  now() + interval '9 days',  'scheduled', null, null),
    ('22222222-2222-4222-8222-222222222222', 'Jordan', 'Blake',
     'Review of my first assignment feedback',   now() - interval '5 days',  'completed', now() - interval '5 days', null),
    ('22222222-2222-4222-8222-222222222222', 'Jordan', 'Blake',
     'Discuss deferring my enrolment this term', now() - interval '1 day',   'cancelled', null, now() - interval '3 days'),

    -- Priya: only visible to Priya and to the admin.
    ('33333333-3333-4333-8333-333333333333', 'Priya', 'Nair',
     'Career pathway questions after graduation', now() + interval '4 days', 'scheduled', null, null),
    ('33333333-3333-4333-8333-333333333333', 'Priya', 'Nair',
     'Clarifying the referencing requirements',   now() - interval '8 days', 'completed', now() - interval '8 days', null);

-- Rate limiting for write endpoints.
--
-- Kept in Postgres rather than in the Next.js process. An in-memory counter is
-- per-instance, so it resets on every deploy and counts separately on each
-- serverless invocation — which is to say it does not rate limit anything the
-- moment the app runs anywhere real. The database is the one component every
-- instance already shares.
--
-- A weighted sliding window: the previous window's count is carried forward in
-- proportion to how much of it still falls inside the trailing window.
--
--     estimate = previous × (1 − elapsed_fraction) + current
--
-- Two rows and one upsert per request. A plain fixed-window counter costs the
-- same and lets a caller spend a full allowance at the end of one window and
-- another at the start of the next — 2× the limit across a boundary. This is
-- an approximation too (it assumes the previous window's requests were evenly
-- spread), which is the standard trade; a per-request log would be exact and
-- cost a row per request.

create table public.rate_limits (
    bucket text not null,
    window_start timestamptz not null,
    count integer not null default 0,

    primary key (bucket, window_start)
);

comment on table public.rate_limits is
    'Sliding-window request counters. Only ever touched by consume_sliding_window().';

-- Unreachable directly: RLS on with no policies, and no grants. The SECURITY
-- DEFINER functions below are the only way in.
alter table public.rate_limits enable row level security;

revoke all on table public.rate_limits from anon, authenticated;

/**
 * The shared mechanism. Not callable directly: the two wrappers below decide
 * what a bucket may be, which is the whole security boundary.
 */
create or replace function public.consume_sliding_window(
    p_bucket text,
    p_limit integer,
    p_window_seconds integer
)
returns table (allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_now timestamptz := clock_timestamp();
    v_window interval := make_interval(secs => p_window_seconds);
    v_current timestamptz;
    v_previous timestamptz;
    v_current_count integer := 0;
    v_previous_count integer := 0;
    v_elapsed numeric;
    v_estimate numeric;
begin
    v_current := to_timestamp(
        floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
    );
    v_previous := v_current - v_window;

    -- Count this request first, so the decision includes it. A request that
    -- is about to be refused still cost us the work of handling it.
    insert into public.rate_limits as r (bucket, window_start, count)
    values (p_bucket, v_current, 1)
    on conflict (bucket, window_start)
        do update set count = r.count + 1
    returning r.count into v_current_count;

    select coalesce(count, 0) into v_previous_count
    from public.rate_limits
    where bucket = p_bucket and window_start = v_previous;

    -- How far into the current window we are, 0..1.
    v_elapsed := extract(epoch from v_now - v_current) / p_window_seconds;
    v_estimate := (coalesce(v_previous_count, 0) * (1 - v_elapsed)) + v_current_count;

    -- Opportunistic cleanup, bounded: only windows already two behind.
    delete from public.rate_limits
    where bucket = p_bucket and window_start < v_previous;

    return query select
        v_estimate <= p_limit,
        greatest(p_limit - ceil(v_estimate)::integer, 0),
        -- When the oldest contribution falls out of the window. Approximate,
        -- because the estimate decays continuously rather than at a step.
        v_current + v_window;
end;
$$;

revoke execute on function public.consume_sliding_window(text, integer, integer)
    from public, anon, authenticated;

/**
 * Per-user limiting, called by the request's own session.
 *
 * The bucket is still derived from `auth.uid()` here and is deliberately not
 * a parameter: a caller who could name the bucket could exhaust someone
 * else's allowance and lock them out.
 */
create or replace function public.consume_rate_limit(
    p_action text,
    p_limit integer,
    p_window_seconds integer
)
returns table (allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user uuid := (select auth.uid());
begin
    if v_user is null then
        raise exception 'consume_rate_limit requires an authenticated caller'
            using errcode = 'insufficient_privilege';
    end if;

    return query select *
    from public.consume_sliding_window(
        'user:' || v_user::text || ':' || p_action,
        p_limit,
        p_window_seconds
    );
end;
$$;

grant execute on function public.consume_rate_limit(text, integer, integer) to authenticated;

/**
 * Limiting keyed by something the *server* chose — in practice a client IP.
 *
 * This is the function that accepts an arbitrary subject, which is exactly why
 * only `service_role` may call it. The key never comes from the browser: the
 * route handler reads it from a proxy header and calls this with the
 * service-role client, so a client cannot nominate a bucket and drain it.
 *
 * ⚠ A forwarded-for header is only as trustworthy as the proxy in front of
 * the app. Behind a platform that overwrites it (Vercel, Cloudflare, an
 * ingress you control) it is reliable; exposed directly to the internet it is
 * attacker-controlled and this becomes worthless. The application declines to
 * limit at all when it cannot identify a client, rather than putting every
 * caller in one shared bucket.
 */
create or replace function public.consume_rate_limit_for(
    p_subject text,
    p_action text,
    p_limit integer,
    p_window_seconds integer
)
returns table (allowed boolean, remaining integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
    if coalesce(btrim(p_subject), '') = '' then
        raise exception 'consume_rate_limit_for requires a subject'
            using errcode = 'invalid_parameter_value';
    end if;

    return query select *
    from public.consume_sliding_window(
        p_subject || ':' || p_action,
        p_limit,
        p_window_seconds
    );
end;
$$;

revoke execute on function public.consume_rate_limit_for(text, text, integer, integer)
    from public, anon, authenticated;
grant execute on function public.consume_rate_limit_for(text, text, integer, integer) to service_role;

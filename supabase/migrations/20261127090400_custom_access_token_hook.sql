-- Put the user's role (and name) into the access token.
--
-- Before this, resolving the caller cost one `profiles` lookup on every single
-- API request, purely to learn a value that changes perhaps once in an
-- account's lifetime. GoTrue calls this hook when it mints a token, so the
-- role travels inside the JWT and `resolveActor()` needs no database round
-- trip at all.
--
-- ⚠ The trade-off, stated plainly: a claim is a snapshot. Demote an admin and
-- their existing token still says `admin` until it expires. Three things keep
-- that from mattering:
--
--   1. **RLS does not read this claim.** `public.is_admin()` still reads
--      `profiles`, so the database never trusts a token's word about
--      privilege. A demoted admin calling the admin endpoint inside the stale
--      window gets their own rows, not everyone's — the claim can mislead the
--      application layer, never the data layer.
--   2. **Role changes revoke sessions** (`public.revoke_user_sessions`, below,
--      called by `npm run user:role`), so the stale window cannot be refreshed
--      past the current token's expiry.
--   3. **`jwt_expiry` is 15 minutes**, which is what that window is bounded to.
--
-- Trusting the claim in RLS as well would remove the remaining lookup
-- entirely, and is what Supabase's own RBAC guide does — but it would make
-- privilege revocation take up to 15 minutes to reach the database. Not worth
-- it for one indexed read on a primary key.

create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
    v_claims jsonb := event -> 'claims';
    v_role public.app_role;
    v_first_name text;
    v_last_name text;
begin
    select p.role, p.first_name, p.last_name
    into v_role, v_first_name, v_last_name
    from public.profiles p
    where p.id = (event ->> 'user_id')::uuid;

    -- A token must still be issued if the profile is somehow missing; the
    -- application falls back to reading `profiles` when the claim is absent,
    -- so a failure here degrades rather than locks the user out.
    if v_role is not null then
        v_claims := jsonb_set(v_claims, '{app_role}', to_jsonb(v_role::text));
        v_claims := jsonb_set(v_claims, '{first_name}', to_jsonb(coalesce(v_first_name, '')));
        v_claims := jsonb_set(v_claims, '{last_name}', to_jsonb(coalesce(v_last_name, '')));
    end if;

    return jsonb_set(event, '{claims}', v_claims);
end;
$$;

-- Only GoTrue may run the hook. Granting it more widely would let a client
-- call it with any user_id and read that user's name and role.
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from authenticated, anon, public;

-- The hook runs as supabase_auth_admin, which has no access to `public` by
-- default, so it needs its own read path to profiles.
grant usage on schema public to supabase_auth_admin;
grant select on table public.profiles to supabase_auth_admin;

create policy "Auth admin can read profiles to mint claims"
    on public.profiles for select
    to supabase_auth_admin
    using (true);

-- ---------------------------------------------------------------------------
-- Session revocation
-- ---------------------------------------------------------------------------

/**
 * Sign a user out everywhere, so a role change cannot be ridden out on an old
 * session.
 *
 * Deleting the session invalidates the refresh token immediately; the access
 * token already in the user's hands stays valid until it expires, which is
 * why `jwt_expiry` is short and why RLS does not trust the claim.
 *
 * service_role only. This is an operator action, invoked by
 * `npm run user:role` right after it changes the role.
 */
create or replace function public.revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_deleted integer;
begin
    delete from auth.sessions where user_id = p_user_id;
    get diagnostics v_deleted = row_count;

    return v_deleted;
end;
$$;

revoke execute on function public.revoke_user_sessions(uuid) from public, anon, authenticated;
grant execute on function public.revoke_user_sessions(uuid) to service_role;

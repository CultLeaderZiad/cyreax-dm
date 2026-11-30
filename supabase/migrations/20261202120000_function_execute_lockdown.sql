-- Lock server-only public functions so the Data API cannot call them.
--
-- Postgres grants EXECUTE to PUBLIC on every new function. Supabase also
-- grants EXECUTE directly to anon and authenticated, so REVOKE FROM PUBLIC
-- (what the earlier migrations did) leaves those roles able to call the
-- function. claim_inbound_events returns inbound message rows.
--
-- Client audit (app/, components/, hooks/, lib/): no browser client calls
-- .rpc(). Every call site uses the service-role client
-- (getSupabaseBypassClient, or a Db passed from a route that already uses it):
--   claim_inbound_events, take_inbound_rate_slot  lib/inbound-worker.ts, lib/rate-limit.ts
--   claim_flow_jobs, bump_flow_node_stat          lib/flows/runtime.ts
--   increment_usage                               lib/billing/enforce.ts
--   match_knowledge_chunks                        lib/ai-agent/service.ts
--   cyreax_review_payment                         app/api/admin/payments/[id]/route.ts
--   set_agent_byok_key, get_agent_byok_key        app/api/agents/route.ts, lib/llm-provider.ts
-- cyreax_call_cron is only invoked by pg_cron (the function owner). Trigger
-- functions (handle_new_user, handle_new_auth_user, helixa_create_default_workspace,
-- rls_auto_enable) are not RPCs. helixa_set_policy is a migration helper.
--
-- Kept executable by authenticated, and only authenticated, because RLS
-- policies call them as the signed-in role. Anon does not need them (policies
-- are TO authenticated). search_path stays pinned.
--   helixa_is_account_owner(uuid)
--   helixa_owns_profile(bigint)
--   helixa_is_admin()
--   helixa_workspace_role(uuid)
--   helixa_can_read_workspace(uuid)
--
-- Additive. ROLLBACK (re-opens the RPCs; do not run on purpose):
--   GRANT EXECUTE ON FUNCTION public.claim_inbound_events(integer, integer) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.take_inbound_rate_slot(text, integer, integer) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.claim_flow_jobs(integer, integer) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.bump_flow_node_stat(uuid, text, integer, integer) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.increment_usage(uuid, text, text, integer) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.cyreax_review_payment(uuid, text, uuid, text, text, boolean) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.cyreax_call_cron(text) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.set_agent_byok_key(uuid, uuid, text, text, text) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.get_agent_byok_key(uuid, uuid, text) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.handle_new_auth_user() TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.helixa_create_default_workspace() TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.helixa_set_policy(text, text, text, text, text) TO anon, authenticated;
--   GRANT EXECUTE ON FUNCTION public.rls_auto_enable() TO anon, authenticated;
--   ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.lock_server_function(sig text, fixed_path text)
RETURNS void
LANGUAGE plpgsql
AS $$
BEGIN
  IF to_regprocedure(sig) IS NULL THEN
    RAISE NOTICE 'function execute lockdown: % is not installed', sig;
    RETURN;
  END IF;
  EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', sig);
  IF fixed_path IS NOT NULL THEN
    EXECUTE format('ALTER FUNCTION %s SET search_path = %s', sig, fixed_path);
  END IF;
END;
$$;

-- Explicit signatures. search_path is pinned on SECURITY DEFINER bodies.
-- cyreax_call_cron and the BYOK helpers already include extensions/vault;
-- narrowing them to public would hide net, vault, and pgcrypto.
SELECT pg_temp.lock_server_function('public.claim_inbound_events(integer, integer)', 'public');
SELECT pg_temp.lock_server_function('public.take_inbound_rate_slot(text, integer, integer)', 'public');
SELECT pg_temp.lock_server_function('public.claim_flow_jobs(integer, integer)', 'public');
SELECT pg_temp.lock_server_function('public.bump_flow_node_stat(uuid, text, integer, integer)', 'public');
SELECT pg_temp.lock_server_function('public.increment_usage(uuid, text, text, integer)', 'public');
SELECT pg_temp.lock_server_function('public.cyreax_review_payment(uuid, text, uuid, text, text)', 'public');
SELECT pg_temp.lock_server_function('public.cyreax_review_payment(uuid, text, uuid, text, text, boolean)', 'public');
SELECT pg_temp.lock_server_function('public.cyreax_call_cron(text)', 'public, extensions, vault');
SELECT pg_temp.lock_server_function('public.set_agent_byok_key(uuid, uuid, text, text, text)', 'public, extensions');
SELECT pg_temp.lock_server_function('public.get_agent_byok_key(uuid, uuid, text)', 'public, extensions');
SELECT pg_temp.lock_server_function('public.handle_new_user()', 'public');
SELECT pg_temp.lock_server_function('public.handle_new_auth_user()', 'public');
SELECT pg_temp.lock_server_function('public.helixa_create_default_workspace()', 'public');
SELECT pg_temp.lock_server_function('public.helixa_set_policy(text, text, text, text, text)', 'public');
SELECT pg_temp.lock_server_function('public.rls_auto_enable()', 'public');

-- match_knowledge_chunks(bigint, vector(384), text, int) needs the vector
-- type, which is not present in every database. rls_auto_enable's argument
-- list has varied. Lock every overload of these names.
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig, p.prosecdef AS definer,
           EXISTS (
             SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
             WHERE cfg LIKE 'search_path=%'
           ) AS has_path
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN ('match_knowledge_chunks', 'rls_auto_enable')
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn.sig);
    IF fn.definer AND NOT fn.has_path THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn.sig);
    END IF;
  END LOOP;
END $$;

-- RLS helpers. Authenticated keeps EXECUTE; anon and PUBLIC do not.
DO $$
DECLARE
  sig text;
BEGIN
  FOREACH sig IN ARRAY ARRAY[
    'public.helixa_is_account_owner(uuid)',
    'public.helixa_owns_profile(bigint)',
    'public.helixa_is_admin()',
    'public.helixa_workspace_role(uuid)',
    'public.helixa_can_read_workspace(uuid)'
  ]
  LOOP
    IF to_regprocedure(sig) IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', sig);
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', sig);
  END LOOP;
END $$;

-- Any other SECURITY DEFINER function in public still missing a fixed
-- search_path (scripts that predate the phase migrations).
-- Skip extension members (pgvector lives in public and is owned by
-- supabase_admin) and anything this role does not own. postgres cannot
-- ALTER those, and is not a member of supabase_admin.
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND pg_get_userbyid(p.proowner) = current_user
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND NOT EXISTS (
        SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
        WHERE cfg LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', fn.sig);
  END LOOP;
END $$;

-- Future functions created by the migration role (postgres) no longer receive
-- Supabase's extra EXECUTE grant to anon and authenticated. Postgres still
-- grants EXECUTE to PUBLIC on each new function; revoke that per function.
-- Do not ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin: postgres is not
-- a member of that role (42501).
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated;

COMMIT;

-- Supabase advisor fixes that are safe to apply without production stats.
--
-- 1. Mutable search_path. Every public function this role owns that still
--    has no fixed search_path gets `public, extensions`. Extension members
--    are skipped: pgvector is installed in public and its functions
--    (halfvec and the rest) are owned by supabase_admin, which postgres
--    cannot ALTER (42501). SECURITY DEFINER functions were pinned in
--    20261202120000_function_execute_lockdown.sql and are skipped here, so
--    cyreax_call_cron keeps vault on its path. `extensions` stays on this
--    path so match_knowledge_chunks(bigint, vector(384), text, int) can
--    still see the vector operators.
--
-- 2. Exact duplicate indexes. When two non-primary indexes on the same table
--    have the same columns, opclass, uniqueness, predicate and expressions,
--    and the one dropped does not back a constraint, the lexicographically
--    later name is dropped. Pairs this is aimed at, when both were created
--    from scripts/ and the phase migrations:
--      conversations(user_id): idx_conversations_user_id, idx_conversations_user
--      messages(conversation_id): idx_messages_conversation_id, idx_messages_conversation
--      ai_usage_log(user_id, created_at): ai_usage_log_user_id_created_at_idx, idx_ai_usage_user_date
--    A non-unique index whose columns are exactly the primary key (for example
--    idx_subscriptions_user on subscriptions(user_id)) is dropped too.
--
-- Unused-index advisor findings are not applied. A low idx_scan count is not
-- proof an index is unused, and pg_stat_user_indexes is empty on a fresh
-- database.
--
-- Additive. ROLLBACK:
--   ALTER FUNCTION public.match_knowledge_chunks(bigint, vector, text, integer) RESET search_path;
--   Recreate any dropped index from the script or migration that defined it.
--   There is no catalog of which names this file dropped; check the NOTICE
--   lines from the run.

DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind = 'f'
      AND pg_get_userbyid(p.proowner) = current_user
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.deptype = 'e')
      AND NOT EXISTS (
        SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) cfg
        WHERE cfg LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', fn.sig);
  END LOOP;
END $$;

DO $$
DECLARE
  victim text;
BEGIN
  FOR victim IN
    SELECT format('%I.%I', n.nspname, c.relname)
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_index i2 ON i2.indrelid = i.indrelid
      AND i2.indexrelid <> i.indexrelid
      AND i2.indisunique = i.indisunique
      AND i2.indisprimary = i.indisprimary
      AND i2.indkey = i.indkey
      AND i2.indclass = i.indclass
      AND i2.indoption = i.indoption
      AND i2.indexprs IS NOT DISTINCT FROM i.indexprs
      AND i2.indpred IS NOT DISTINCT FROM i.indpred
    JOIN pg_class c2 ON c2.oid = i2.indexrelid
    WHERE n.nspname = 'public'
      AND i.indisprimary = false
      AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conindid = i.indexrelid)
      AND c.relname > c2.relname
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS %s', victim);
    RAISE NOTICE 'dropped duplicate index %', victim;
  END LOOP;

  FOR victim IN
    SELECT format('%I.%I', n.nspname, c.relname)
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_index pk ON pk.indrelid = i.indrelid AND pk.indisprimary
    WHERE n.nspname = 'public'
      AND i.indisprimary = false
      AND i.indisunique = false
      AND i.indkey = pk.indkey
      AND i.indexprs IS NULL
      AND i.indpred IS NULL
      AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conindid = i.indexrelid)
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS %s', victim);
    RAISE NOTICE 'dropped index that duplicates the primary key %', victim;
  END LOOP;
END $$;

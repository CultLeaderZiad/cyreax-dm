-- Daily Whop membership reconciliation.
-- pg_cron calls public.cyreax_call_cron('whop-reconcile'), which GETs
-- /api/cron/whop-reconcile with the vault secret cyreax_cron_secret
-- (see 20261113120000_pg_cron_scheduler.sql). Until pg_cron and that
-- function exist, this file does nothing.
--
-- 03:11 UTC, away from dunning (04:23) and client reports (05:41).
--
-- Additive. ROLLBACK:
--   select cron.unschedule(jobid) from cron.job where jobname = 'cyreax_whop_reconcile';

DO $$
DECLARE
  existing bigint;
BEGIN
  IF to_regnamespace('cron') IS NULL OR to_regprocedure('public.cyreax_call_cron(text)') IS NULL THEN
    RAISE NOTICE 'whop reconcile cron: pg_cron or cyreax_call_cron is not installed; skipping schedule';
    RETURN;
  END IF;
  FOR existing IN SELECT jobid FROM cron.job WHERE jobname = 'cyreax_whop_reconcile'
  LOOP
    PERFORM cron.unschedule(existing);
  END LOOP;
  PERFORM cron.schedule(
    'cyreax_whop_reconcile',
    '11 3 * * *',
    $cron$select public.cyreax_call_cron('whop-reconcile')$cron$
  );
END $$;

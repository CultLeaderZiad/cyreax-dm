-- Tokens and secrets are for the server only. Revoking a single column does
-- nothing while the role can still read the whole table, so the table-level
-- SELECT goes and every other column is granted back.
-- The server uses the service role and is not affected. Safe to run again.
-- A column added to these tables later is hidden from the browser until granted.
DO $$
DECLARE
  item record;
  safe text;
BEGIN
  FOR item IN
    SELECT * FROM (VALUES
      ('users', ARRAY['access_token']),
      ('platform_connections', ARRAY['access_token', 'refresh_token']),
      ('account_onboarding', ARRAY['telegram_bot_token']),
      ('outgoing_webhook_endpoints', ARRAY['secret_ciphertext']),
      ('webchat_visitors', ARRAY['secret_hash']),
      ('flow_runs', ARRAY['step_token']),
      ('client_report_runs', ARRAY['share_token'])
    ) AS t(tbl, secret)
  LOOP
    CONTINUE WHEN to_regclass('public.' || item.tbl) IS NULL;
    SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO safe
    FROM pg_attribute
    WHERE attrelid = to_regclass('public.' || item.tbl)
      AND attnum > 0 AND NOT attisdropped
      AND attname <> ALL (item.secret);
    EXECUTE format('REVOKE SELECT ON public.%I FROM PUBLIC, anon, authenticated', item.tbl);
    EXECUTE format('GRANT SELECT (%s) ON public.%I TO anon, authenticated', safe, item.tbl);
  END LOOP;
END $$;

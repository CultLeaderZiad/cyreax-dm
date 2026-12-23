-- Run in the Supabase SQL editor. Safe to run more than once; deletes nothing.
--
-- 1. Webchat visitor ids are hex strings. As bigint, every webchat message was
--    rejected and lost while the visitor was told it had been sent.
-- 2. Columns the app reads or writes that no earlier file in this repo creates.
--
-- Databases differ, so each change runs on its own: one that does not apply is
-- reported in the result table instead of stopping the rest.
DROP TABLE IF EXISTS cyreax_fix_result;
CREATE TEMP TABLE cyreax_fix_result (step int, result text, change text);

DO $do$
DECLARE
  changes text[] := ARRAY[
    $q$ALTER TABLE public.conversations ALTER COLUMN recipient_id TYPE text$q$,
    $q$ALTER TABLE public.messages ALTER COLUMN sender_id TYPE text$q$,
    $q$ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS is_team_member boolean NOT NULL DEFAULT false$q$,
    $q$ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS is_flagged boolean NOT NULL DEFAULT false$q$,
    $q$ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS flagged_reason text$q$,
    $q$ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS signup_ip text$q$,
    $q$ALTER TABLE public.accounts ADD COLUMN IF NOT EXISTS subscription_status text$q$,
    $q$ALTER TABLE public.users ADD COLUMN IF NOT EXISTS email text$q$,
    $q$ALTER TABLE public.users ADD COLUMN IF NOT EXISTS page_id text$q$,
    $q$ALTER TABLE public.users ADD COLUMN IF NOT EXISTS business_account_id text$q$,
    $q$ALTER TABLE public.admin_audit_log ADD COLUMN IF NOT EXISTS admin_id uuid$q$,
    $q$ALTER TABLE public.admin_audit_log ALTER COLUMN admin_user_id DROP NOT NULL$q$,
    $q$ALTER TABLE public.ai_copy_suggestions ADD COLUMN IF NOT EXISTS prompt_context text$q$,
    $q$ALTER TABLE public.ai_copy_suggestions ADD COLUMN IF NOT EXISTS suggested_text text$q$,
    $q$ALTER TABLE public.ai_copy_suggestions ADD COLUMN IF NOT EXISTS accepted boolean$q$,
    $q$ALTER TABLE public.ai_copy_suggestions ALTER COLUMN original_text DROP NOT NULL$q$,
    $q$ALTER TABLE public.automation_events ADD COLUMN IF NOT EXISTS metadata jsonb$q$,
    $q$ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS trigger_source text$q$,
    $q$ALTER TABLE public.knowledge_sources ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now()$q$,
    $q$ALTER TABLE public.newsletter_subscribers ADD COLUMN IF NOT EXISTS name text$q$,
    $q$ALTER TABLE public.plan_agents ADD COLUMN IF NOT EXISTS is_enabled boolean NOT NULL DEFAULT true$q$,
    $q$ALTER TABLE public.plan_agents ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now()$q$,
    $q$ALTER TABLE public.platform_connections ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true$q$,
    $q$CREATE UNIQUE INDEX IF NOT EXISTS products_source_external_key ON public.products (user_id, source, external_id)$q$
  ];
BEGIN
  FOR i IN 1 .. array_length(changes, 1) LOOP
    BEGIN
      EXECUTE changes[i];
      INSERT INTO cyreax_fix_result VALUES (i, 'ok', changes[i]);
    EXCEPTION WHEN OTHERS THEN
      INSERT INTO cyreax_fix_result VALUES (i, 'skipped: ' || SQLERRM, changes[i]);
    END;
  END LOOP;
END
$do$;

-- Anything not "ok" is listed first.
SELECT result, change FROM cyreax_fix_result ORDER BY (result = 'ok'), step;

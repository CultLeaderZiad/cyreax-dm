-- Run in the Supabase SQL editor. Safe to run more than once; deletes nothing.
--
-- 1. Webchat visitor ids are hex strings. As bigint, every webchat message was
--    rejected and lost while the visitor was told it had been sent.
-- 2. Columns the app reads or writes that no earlier file in this repo creates.
--    Where your database already has them, nothing happens.
BEGIN;

ALTER TABLE public.conversations ALTER COLUMN recipient_id TYPE text;
ALTER TABLE public.messages ALTER COLUMN sender_id TYPE text;

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS is_team_member boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_flagged boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flagged_reason text,
  ADD COLUMN IF NOT EXISTS signup_ip text,
  ADD COLUMN IF NOT EXISTS subscription_status text;
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS page_id text,
  ADD COLUMN IF NOT EXISTS business_account_id text;
ALTER TABLE public.admin_audit_log ADD COLUMN IF NOT EXISTS admin_id uuid;
ALTER TABLE public.admin_audit_log ALTER COLUMN admin_user_id DROP NOT NULL;
ALTER TABLE public.ai_copy_suggestions ADD COLUMN IF NOT EXISTS prompt_context text;
ALTER TABLE public.ai_copy_suggestions ALTER COLUMN original_text DROP NOT NULL;
ALTER TABLE public.automation_events ADD COLUMN IF NOT EXISTS metadata jsonb;
ALTER TABLE public.automations ADD COLUMN IF NOT EXISTS trigger_source text;
ALTER TABLE public.knowledge_sources ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.newsletter_subscribers ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE public.plan_agents
  ADD COLUMN IF NOT EXISTS is_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();
ALTER TABLE public.platform_connections ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
CREATE UNIQUE INDEX IF NOT EXISTS products_source_external_key ON public.products (user_id, source, external_id);

COMMIT;

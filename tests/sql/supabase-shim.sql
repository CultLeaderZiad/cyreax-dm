-- Minimal stand-in for a Supabase project, enough to run this repo's
-- security/payment migrations on plain Postgres in tests and CI.
-- Pre-existing tables follow scripts/12, 14, 16, 17, 34, 36 and the phase
-- migrations they come from. Not a full schema.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE IF NOT EXISTS storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
  $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA storage TO anon, authenticated, service_role;
-- Supabase's "Public Access" style policy from scripts/08, to prove it is dropped.
CREATE POLICY "Public Access" ON storage.objects FOR ALL TO public USING (bucket_id = 'media') WITH CHECK (bucket_id = 'media');

CREATE TABLE public.accounts (
  id uuid PRIMARY KEY, email text, role text NOT NULL DEFAULT 'customer',
  plan text NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial', 'monthly', 'one_time', 'expired')),
  trial_ends_at timestamptz, updated_at timestamptz
);
CREATE TABLE public.users (
  id bigint PRIMARY KEY, account_id uuid, workspace_id uuid, username text, email text,
  access_token text, business_account_id bigint, page_id text,
  plan text, trial_ends_at timestamptz, updated_at timestamptz
);
CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, price_usd numeric(10,2) NOT NULL,
  billing_cycle text NOT NULL DEFAULT 'monthly', is_active boolean NOT NULL DEFAULT true, price_yearly numeric(10,2),
  description text, features jsonb NOT NULL DEFAULT '[]', created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now()
);
CREATE TABLE public.payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  transaction_reference text NOT NULL, note text, amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by bigint, reviewed_at timestamptz, rejection_reason text,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(),
  plan_id uuid REFERENCES public.plans(id), proof_note text,
  payment_method text DEFAULT 'vodafone_cash' CHECK (payment_method IN ('stripe', 'vodafone_cash'))
);
CREATE TABLE public.billing_accounts (
  account_id uuid PRIMARY KEY, plan_id text NOT NULL, status text NOT NULL DEFAULT 'trialing',
  interval text NOT NULL DEFAULT 'month', provider text, provider_customer_id text, provider_subscription_id text,
  current_period_end timestamptz, trial_ends_at timestamptz, cancel_at_period_end boolean NOT NULL DEFAULT false,
  scheduled_plan_id text, grace_until timestamptz, dunning_step integer NOT NULL DEFAULT 0, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.subscriptions (
  user_id bigint PRIMARY KEY, stripe_subscription_id text, plan_type text, status text,
  payment_method text, current_period_end timestamptz, updated_at timestamptz
);
CREATE TABLE public.app_settings (key text PRIMARY KEY, value jsonb NOT NULL, updated_at timestamptz DEFAULT now());
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read access for app_settings" ON public.app_settings FOR SELECT TO authenticated, anon USING (true);
CREATE TABLE public.manual_payments (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id bigint, phone_number text, amount numeric);
CREATE TABLE public.admin_audit_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), admin_user_id bigint, action text);
CREATE TABLE public.payment_methods (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), provider text, config jsonb);
CREATE TABLE public.sessions (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id bigint, session_token text);

CREATE TABLE public.account_agent_settings (
  account_id uuid NOT NULL, agent_id uuid NOT NULL, is_enabled boolean DEFAULT true,
  byok_key_encrypted bytea, byok_provider text, byok_connected_at timestamptz, last_used_at timestamptz,
  PRIMARY KEY (account_id, agent_id)
);
CREATE SCHEMA IF NOT EXISTS extensions;

-- Supabase's default: anon/authenticated get table privileges in public.
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

-- From supabase/migrations/20260930_phase1_rls_realtime.sql
CREATE OR REPLACE FUNCTION public.helixa_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM public.accounts a WHERE a.id = auth.uid() AND a.role = 'admin') $$;
CREATE OR REPLACE FUNCTION public.helixa_owns_profile(profile_id bigint) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
  $$ SELECT EXISTS (SELECT 1 FROM public.users u WHERE u.id = profile_id AND u.account_id = auth.uid()) $$;
GRANT EXECUTE ON FUNCTION public.helixa_is_admin(), public.helixa_owns_profile(bigint) TO authenticated;

-- Supabase grants EXECUTE on new public functions directly to anon and
-- authenticated (not only via PUBLIC). Recreate that so the lockdown
-- migration is what removes it. RLS helpers are included on purpose.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.helixa_is_admin() TO PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.helixa_owns_profile(bigint) TO PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.helixa_is_account_owner(target_account uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT target_account = auth.uid() $$;
CREATE OR REPLACE FUNCTION public.helixa_workspace_role(target_workspace uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT 'owner'::text $$;
CREATE OR REPLACE FUNCTION public.helixa_can_read_workspace(target_workspace uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER AS $$ SELECT target_workspace IS NOT NULL $$;
GRANT EXECUTE ON FUNCTION public.helixa_is_account_owner(uuid), public.helixa_workspace_role(uuid), public.helixa_can_read_workspace(uuid) TO PUBLIC, anon, authenticated;

-- Server-only functions that exist in prod (phase migrations are not applied
-- in this harness). Signatures match the migrations, except match_knowledge_chunks,
-- whose real argument is vector(384); pgvector is not installed here, so the
-- lockdown migration revokes every overload by name.
CREATE OR REPLACE FUNCTION public.claim_inbound_events(batch_size integer, lock_seconds integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER AS $$ SELECT 0 $$;
CREATE OR REPLACE FUNCTION public.take_inbound_rate_slot(p_account_key text, p_limit integer, p_window_seconds integer) RETURNS boolean
LANGUAGE sql SECURITY DEFINER AS $$ SELECT true $$;
CREATE OR REPLACE FUNCTION public.claim_flow_jobs(batch_size integer, lock_seconds integer) RETURNS integer
LANGUAGE sql SECURITY DEFINER AS $$ SELECT 0 $$;
CREATE OR REPLACE FUNCTION public.bump_flow_node_stat(p_flow_id uuid, p_node_id text, p_runs integer, p_clicks integer) RETURNS void
LANGUAGE sql SECURITY DEFINER AS $$ SELECT NULL $$;
CREATE OR REPLACE FUNCTION public.increment_usage(p_account uuid, p_metric text, p_period text, p_delta int) RETURNS int
LANGUAGE sql SECURITY DEFINER AS $$ SELECT 0 $$;
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(p_user_id bigint, p_embedding text, p_embedder text, p_limit int)
RETURNS TABLE (id uuid, content text) LANGUAGE sql STABLE AS $$ SELECT NULL::uuid, NULL::text WHERE false $$;
CREATE OR REPLACE FUNCTION public.cyreax_call_cron(job text) RETURNS void
LANGUAGE sql SECURITY DEFINER AS $$ SELECT NULL $$;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.handle_new_auth_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.helixa_create_default_workspace() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN NEW; END $$;
CREATE OR REPLACE FUNCTION public.helixa_set_policy(table_name text, policy_name text, command text, using_expr text, check_expr text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN; END $$;
CREATE OR REPLACE FUNCTION public.rls_auto_enable() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER AS $$ BEGIN RETURN; END $$;

GRANT EXECUTE ON FUNCTION
  public.claim_inbound_events(integer, integer),
  public.take_inbound_rate_slot(text, integer, integer),
  public.claim_flow_jobs(integer, integer),
  public.bump_flow_node_stat(uuid, text, integer, integer),
  public.increment_usage(uuid, text, text, int),
  public.match_knowledge_chunks(bigint, text, text, int),
  public.cyreax_call_cron(text),
  public.handle_new_user(),
  public.handle_new_auth_user(),
  public.helixa_create_default_workspace(),
  public.helixa_set_policy(text, text, text, text, text),
  public.rls_auto_enable()
TO PUBLIC, anon, authenticated;

-- Owned by someone else, with no search_path. The advisor and lockdown
-- loops must leave it alone (postgres is superuser here and could alter it).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'cyreax_other') THEN
    CREATE ROLE cyreax_other NOLOGIN;
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.leave_search_path_alone() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
CREATE OR REPLACE FUNCTION public.leave_definer_alone() RETURNS int LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;
ALTER FUNCTION public.leave_search_path_alone() OWNER TO cyreax_other;
ALTER FUNCTION public.leave_definer_alone() OWNER TO cyreax_other;

-- Duplicate and primary-key-redundant indexes for the advisor migration.
-- conversations / messages / contacts / automation_events match the live
-- project closely enough for the load-test migration (indexes, preview
-- trigger, review-payment updated_at) to apply the same way it does on prod.
CREATE TABLE IF NOT EXISTS public.conversations (
  id bigint PRIMARY KEY,
  user_id bigint,
  recipient_id text,
  recipient_username text,
  platform text,
  created_at timestamptz DEFAULT now(),
  last_message_at timestamptz,
  last_message_preview text
);
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON public.conversations (user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_user ON public.conversations (user_id);
CREATE INDEX IF NOT EXISTS idx_accounts_pkey_dup ON public.accounts (id);

CREATE TABLE IF NOT EXISTS public.messages (
  id text PRIMARY KEY,
  conversation_id bigint,
  user_id bigint,
  sender_id text,
  sender_username text,
  content text,
  platform text,
  direction text,
  is_from_instagram boolean,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.automation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint,
  automation_id uuid,
  event_type text,
  recipient_id text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint NOT NULL,
  channel text NOT NULL,
  external_id text NOT NULL,
  email text,
  phone text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS contacts_user_channel_external_idx
  ON public.contacts (user_id, channel, external_id);

CREATE TABLE IF NOT EXISTS public.ai_answer_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint,
  contact_external_id text,
  handoff boolean,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.workspaces (
  id uuid PRIMARY KEY,
  name text,
  owner_account_id uuid,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.workspace_members (
  workspace_id uuid,
  account_id uuid,
  role text,
  created_at timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.platform_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint,
  account_id uuid,
  platform text,
  page_id text,
  external_account_id text,
  metadata jsonb,
  access_token text
);
CREATE TABLE IF NOT EXISTS public.automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint,
  platform text,
  is_active boolean,
  name text
);

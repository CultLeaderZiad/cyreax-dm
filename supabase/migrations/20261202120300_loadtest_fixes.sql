-- Load-test fixes. Idempotent: the same statements were applied by hand on
-- production, and Supabase runs this file again when it reaches main.
-- Plain CREATE INDEX (not CONCURRENTLY): migrations run in a transaction.
-- Does not touch supabase_admin or ALTER DEFAULT PRIVILEGES FOR ROLE.

-- ---------------------------------------------------------------------------
-- payment_submissions.updated_at (cyreax_review_payment writes this column)
-- ---------------------------------------------------------------------------
ALTER TABLE public.payment_submissions
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

UPDATE public.payment_submissions
SET updated_at = COALESCE(created_at, now())
WHERE updated_at IS NULL;

ALTER TABLE public.payment_submissions
  ALTER COLUMN updated_at SET DEFAULT now();

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'payment_submissions'
      AND column_name = 'updated_at'
      AND is_nullable = 'YES'
  ) THEN
    ALTER TABLE public.payment_submissions
      ALTER COLUMN updated_at SET NOT NULL;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- messages: conversation timeline. automation_events: comment dedupe.
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS messages_conversation_created_idx
  ON public.messages (conversation_id, created_at DESC);

ALTER TABLE public.automation_events
  ADD COLUMN IF NOT EXISTS recipient_id text;

ALTER TABLE public.automation_events
  ADD COLUMN IF NOT EXISTS comment_id text;

CREATE INDEX IF NOT EXISTS automation_events_comment_id_idx
  ON public.automation_events (comment_id)
  WHERE comment_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- Inbox preview maintained on the conversation, so the list does not scan
-- messages for every row.
-- ---------------------------------------------------------------------------
ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS last_message_at timestamptz;

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS last_message_preview text;

CREATE OR REPLACE FUNCTION public.touch_conversation_last_message()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.conversations
  SET last_message_at = NEW.created_at,
      last_message_preview = left(COALESCE(NEW.content, ''), 280)
  WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS conversations_touch_last_message ON public.messages;
CREATE TRIGGER conversations_touch_last_message
  AFTER INSERT ON public.messages
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_conversation_last_message();

REVOKE ALL ON FUNCTION public.touch_conversation_last_message() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.touch_conversation_last_message() TO service_role;

UPDATE public.conversations c
SET last_message_at = src.created_at,
    last_message_preview = left(COALESCE(src.content, ''), 280)
FROM (
  SELECT DISTINCT ON (conversation_id) conversation_id, content, created_at
  FROM public.messages
  WHERE conversation_id IS NOT NULL
  ORDER BY conversation_id, created_at DESC
) src
WHERE c.id = src.conversation_id;

-- ---------------------------------------------------------------------------
-- One contact per (user, channel, external id). Drop extras only when the
-- unique index is not already there, so a second run does not delete rows.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF to_regclass('public.contacts') IS NULL THEN
    RETURN;
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'contacts_user_channel_external_idx'
  ) THEN
    RETURN;
  END IF;
  DELETE FROM public.contacts c
  WHERE c.ctid IN (
    SELECT ctid FROM (
      SELECT ctid,
             row_number() OVER (
               PARTITION BY user_id, channel, external_id
               ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, ctid DESC
             ) AS rn
      FROM public.contacts
    ) ranked
    WHERE ranked.rn > 1
  );
  CREATE UNIQUE INDEX contacts_user_channel_external_idx
    ON public.contacts (user_id, channel, external_id);
END $$;

-- ---------------------------------------------------------------------------
-- One round trip for the dashboard overview. security definer, pinned
-- search_path, only the signed-in account (or a member of that profile's
-- workspace). EXECUTE is granted to authenticated and nobody else.
-- Profile ids are text so values above 2^53 are not rounded.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cyreax_dashboard_stats(
  p_profile_id text,
  p_platforms text[] DEFAULT NULL,
  p_range text DEFAULT '7d'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  allowed boolean := false;
  span interval;
  now_ts timestamptz := now();
  cur_from timestamptz;
  prev_from timestamptz;
  has_direction boolean := false;
  total_automations int := 0;
  active_triggers int := 0;
  audience int := 0;
  messages_sent int := 0;
  recent jsonb := '[]'::jsonb;
  pending boolean := false;
  sub_method text;
  sub_end timestamptz;
  days_to_renew int := 0;
  needs_renewal boolean := false;
  conv_cur int := 0;
  conv_prev int := 0;
  lead_cur int := 0;
  lead_prev int := 0;
  reply_cur int := 0;
  reply_prev int := 0;
  med_cur int;
  med_prev int;
  ai_cur jsonb := '{"answered":0,"handedOff":0}'::jsonb;
  ai_prev jsonb := '{"answered":0,"handedOff":0}'::jsonb;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.users u
    WHERE u.id::text = p_profile_id
      AND (
        u.account_id = uid
        OR public.helixa_is_admin()
        OR (
          u.workspace_id IS NOT NULL
          AND to_regclass('public.workspace_members') IS NOT NULL
          AND EXISTS (
            SELECT 1 FROM public.workspace_members m
            WHERE m.workspace_id = u.workspace_id AND m.account_id = uid
          )
        )
      )
  ) INTO allowed;
  IF NOT allowed THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  span := CASE
    WHEN p_range = 'today' THEN interval '1 day'
    WHEN p_range = '30d' THEN interval '30 days'
    ELSE interval '7 days'
  END;
  cur_from := now_ts - span;
  prev_from := now_ts - (span * 2);

  IF to_regclass('public.automations') IS NOT NULL THEN
    SELECT count(*) INTO total_automations
    FROM public.automations
    WHERE user_id::text = p_profile_id
      AND (p_platforms IS NULL OR platform = ANY (p_platforms));
    SELECT count(*) INTO active_triggers
    FROM public.automations
    WHERE user_id::text = p_profile_id
      AND is_active IS TRUE
      AND (p_platforms IS NULL OR platform = ANY (p_platforms));
  END IF;

  IF to_regclass('public.conversations') IS NOT NULL THEN
    SELECT count(*) INTO audience
    FROM public.conversations
    WHERE user_id::text = p_profile_id
      AND (p_platforms IS NULL OR platform = ANY (p_platforms));
    SELECT count(*) INTO conv_cur
    FROM public.conversations
    WHERE user_id::text = p_profile_id
      AND created_at >= cur_from AND created_at < now_ts + interval '1 second';
    SELECT count(*) INTO conv_prev
    FROM public.conversations
    WHERE user_id::text = p_profile_id
      AND created_at >= prev_from AND created_at < cur_from;
  END IF;

  IF to_regclass('public.messages') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'messages' AND column_name = 'direction'
    ) INTO has_direction;

    IF has_direction THEN
      SELECT count(*) INTO messages_sent
      FROM public.messages
      WHERE user_id::text = p_profile_id
        AND direction = 'out'
        AND (p_platforms IS NULL OR platform = ANY (p_platforms));
      SELECT COALESCE(jsonb_agg(to_jsonb(t)), '[]'::jsonb) INTO recent
      FROM (
        SELECT m.id, m.content, m.created_at, m.sender_username, m.conversation_id::text AS conversation_id, m.platform,
               jsonb_build_object('recipient_username', c.recipient_username, 'platform', c.platform) AS recipient
        FROM public.messages m
        LEFT JOIN public.conversations c ON c.id = m.conversation_id
        WHERE m.user_id::text = p_profile_id
          AND m.direction = 'out'
          AND (p_platforms IS NULL OR m.platform = ANY (p_platforms))
        ORDER BY m.created_at DESC
        LIMIT 8
      ) t;
      SELECT count(*) INTO reply_cur
      FROM public.messages
      WHERE user_id::text = p_profile_id
        AND direction = 'out'
        AND created_at >= cur_from AND created_at < now_ts + interval '1 second';
      SELECT count(*) INTO reply_prev
      FROM public.messages
      WHERE user_id::text = p_profile_id
        AND direction = 'out'
        AND created_at >= prev_from AND created_at < cur_from;
    ELSE
      SELECT count(*) INTO messages_sent
      FROM public.messages
      WHERE user_id::text = p_profile_id
        AND COALESCE(is_from_instagram, false) = false
        AND (p_platforms IS NULL OR platform = ANY (p_platforms));
    END IF;

    SELECT public.cyreax_median_first_response(p_profile_id, cur_from, now_ts + interval '1 second') INTO med_cur;
    SELECT public.cyreax_median_first_response(p_profile_id, prev_from, cur_from) INTO med_prev;
  END IF;

  IF to_regclass('public.contacts') IS NOT NULL THEN
    SELECT count(*) INTO lead_cur
    FROM public.contacts
    WHERE user_id::text = p_profile_id
      AND created_at >= cur_from AND created_at < now_ts + interval '1 second'
      AND (
        (email IS NOT NULL AND btrim(email) <> '')
        OR (phone IS NOT NULL AND btrim(phone) <> '')
      );
    SELECT count(*) INTO lead_prev
    FROM public.contacts
    WHERE user_id::text = p_profile_id
      AND created_at >= prev_from AND created_at < cur_from
      AND (
        (email IS NOT NULL AND btrim(email) <> '')
        OR (phone IS NOT NULL AND btrim(phone) <> '')
      );
  END IF;

  IF to_regclass('public.ai_answer_logs') IS NOT NULL THEN
    SELECT public.cyreax_ai_handling(p_profile_id, cur_from, now_ts + interval '1 second') INTO ai_cur;
    SELECT public.cyreax_ai_handling(p_profile_id, prev_from, cur_from) INTO ai_prev;
  END IF;

  IF to_regclass('public.payment_submissions') IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.payment_submissions
      WHERE user_id::text = p_profile_id AND status = 'pending'
    ) INTO pending;
  END IF;

  IF to_regclass('public.subscriptions') IS NOT NULL THEN
    SELECT payment_method, current_period_end INTO sub_method, sub_end
    FROM public.subscriptions
    WHERE user_id::text = p_profile_id
    LIMIT 1;
    IF sub_method = 'vodafone_cash' AND sub_end IS NOT NULL THEN
      days_to_renew := ceil(extract(epoch FROM (sub_end - now_ts)) / 86400.0)::int;
      needs_renewal := days_to_renew <= 3 AND days_to_renew > 0;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'kpis', jsonb_build_object(
      'range', CASE WHEN p_range IN ('today', '30d') THEN p_range ELSE '7d' END,
      'conversations', jsonb_build_object('current', conv_cur, 'previous', conv_prev),
      'leads', jsonb_build_object('current', lead_cur, 'previous', lead_prev),
      'replies', jsonb_build_object('current', reply_cur, 'previous', reply_prev),
      'medianResponseSeconds', jsonb_build_object('current', med_cur, 'previous', med_prev),
      'aiHandling', jsonb_build_object('current', ai_cur, 'previous', ai_prev)
    ),
    'metrics', jsonb_build_object(
      'totalAutomations', total_automations,
      'activeTriggers', active_triggers,
      'audienceReached', audience,
      'messagesSent', messages_sent
    ),
    'recentActivity', recent,
    'paymentStatus', jsonb_build_object(
      'hasPendingSubmission', pending,
      'needsManualRenewal', needs_renewal,
      'daysToRenew', GREATEST(days_to_renew, 0)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cyreax_median_first_response(
  p_profile_id text,
  p_from timestamptz,
  p_until timestamptz
)
RETURNS int
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
  WITH msgs AS (
    SELECT conversation_id::text AS conversation_id,
           created_at,
           CASE
             WHEN direction IS NOT NULL THEN direction = 'in'
             ELSE COALESCE(is_from_instagram, false)
           END AS inbound
    FROM public.messages
    WHERE user_id::text = p_profile_id
      AND created_at >= p_from
      AND created_at < p_until
  ),
  ordered AS (
    SELECT conversation_id, created_at, inbound,
           row_number() OVER (PARTITION BY conversation_id ORDER BY created_at) AS n
    FROM msgs
  ),
  first_in AS (
    SELECT DISTINCT ON (conversation_id) conversation_id, created_at AS inbound_at
    FROM ordered
    WHERE inbound
    ORDER BY conversation_id, created_at
  ),
  waits AS (
    SELECT DISTINCT ON (m.conversation_id)
           extract(epoch FROM (m.created_at - fi.inbound_at)) AS wait_s
    FROM ordered m
    JOIN first_in fi ON fi.conversation_id = m.conversation_id
    WHERE NOT m.inbound AND m.created_at >= fi.inbound_at
    ORDER BY m.conversation_id, m.created_at
  ),
  ranked AS (
    SELECT wait_s, row_number() OVER (ORDER BY wait_s) AS rn, count(*) OVER () AS n
    FROM waits
  )
  SELECT CASE
    WHEN max(n) IS NULL OR max(n) = 0 THEN NULL
    WHEN max(n) % 2 = 1 THEN round(max(wait_s) FILTER (WHERE rn = (max(n) + 1) / 2))::int
    ELSE round((
      max(wait_s) FILTER (WHERE rn = max(n) / 2)
      + max(wait_s) FILTER (WHERE rn = max(n) / 2 + 1)
    ) / 2.0)::int
  END
  FROM ranked
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cyreax_ai_handling(
  p_profile_id text,
  p_from timestamptz,
  p_until timestamptz
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (
  WITH people AS (
    SELECT contact_external_id::text AS person,
           bool_or(handoff IS TRUE) AS handed
    FROM public.ai_answer_logs
    WHERE user_id::text = p_profile_id
      AND created_at >= p_from
      AND created_at < p_until
      AND contact_external_id IS NOT NULL
      AND contact_external_id::text <> 'playground'
    GROUP BY contact_external_id::text
  )
  SELECT jsonb_build_object(
    'answered', count(*),
    'handedOff', count(*) FILTER (WHERE handed)
  )
  FROM people
  );
END;
$$;

-- Usage meters for the signed-in account, in one statement.
CREATE OR REPLACE FUNCTION public.cyreax_billing_usage(p_workspace uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  workspace uuid := p_workspace;
  ids text[] := ARRAY[]::text[];
  workspaces int := 0;
  channels int := 0;
  contacts int := 0;
  seats int := 1;
  invited int := 0;
  members int := 0;
  ai_replies int := 0;
  broadcasts int := 0;
  period text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');
  month_start timestamptz := date_trunc('month', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC';
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  IF workspace IS NOT NULL AND NOT (
    public.helixa_is_admin()
    OR (
      to_regclass('public.workspace_members') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.workspace_members m
        WHERE m.workspace_id = workspace AND m.account_id = uid
      )
    )
    OR (
      to_regclass('public.workspaces') IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.workspaces w
        WHERE w.id = workspace AND w.owner_account_id = uid
      )
    )
  ) THEN
    workspace := NULL;
  END IF;

  SELECT COALESCE(array_agg(u.id::text), ARRAY[]::text[]) INTO ids
  FROM public.users u
  WHERE u.account_id = uid;

  IF to_regclass('public.workspaces') IS NOT NULL THEN
    SELECT count(*) INTO workspaces
    FROM public.workspaces
    WHERE owner_account_id = uid;
  END IF;

  IF to_regclass('public.contacts') IS NOT NULL AND cardinality(ids) > 0 THEN
    SELECT count(*) INTO contacts
    FROM public.contacts
    WHERE user_id::text = ANY (ids);
  END IF;

  SELECT count(DISTINCT slot) INTO channels
  FROM (
    SELECT CASE
      WHEN access_token IS NOT NULL
        AND access_token NOT IN (
          '', 'facebook_managed', 'telegram_managed', 'workspace_managed',
          'webchat_managed', 'TEST_TOKEN_NOT_REAL', 'revoked_meta'
        )
      THEN 'instagram:' || COALESCE(NULLIF(business_account_id::text, ''), 'connected')
    END AS slot
    FROM public.users
    WHERE account_id = uid
    UNION ALL
    SELECT CASE
      WHEN to_regclass('public.platform_connections') IS NULL THEN NULL
      WHEN COALESCE(metadata->>'is_user_profile', '') IN ('true', 't', '1') THEN NULL
      WHEN platform IS NULL OR platform = '' THEN NULL
      WHEN platform IN ('facebook', 'messenger') THEN 'meta_page:' || COALESCE(NULLIF(page_id, ''), NULLIF(external_account_id, ''), 'unknown')
      ELSE platform || ':' || COALESCE(NULLIF(page_id, ''), NULLIF(external_account_id, ''), 'unknown')
    END
    FROM public.platform_connections
    WHERE to_regclass('public.platform_connections') IS NOT NULL
      AND (
        account_id = uid
        OR (cardinality(ids) > 0 AND user_id::text = ANY (ids))
      )
  ) slots
  WHERE slot IS NOT NULL;

  IF to_regclass('public.agency_team_members') IS NOT NULL THEN
    IF workspace IS NOT NULL THEN
      SELECT count(*) INTO invited
      FROM public.agency_team_members
      WHERE agency_account_id = uid AND status = 'invited';
    ELSE
      SELECT count(*) INTO invited
      FROM public.agency_team_members
      WHERE agency_account_id = uid;
    END IF;
  END IF;

  IF workspace IS NOT NULL AND to_regclass('public.workspace_members') IS NOT NULL THEN
    SELECT count(*) INTO members
    FROM public.workspace_members
    WHERE workspace_id = workspace;
    seats := COALESCE(members, 1) + COALESCE(invited, 0);
  ELSE
    seats := COALESCE(invited, 0) + 1;
  END IF;

  IF to_regclass('public.usage_meters') IS NOT NULL THEN
    SELECT COALESCE((
      SELECT used FROM public.usage_meters
      WHERE account_id = uid AND metric = 'ai_replies' AND period = period
      LIMIT 1
    ), 0) INTO ai_replies;
    SELECT COALESCE((
      SELECT used FROM public.usage_meters
      WHERE account_id = uid AND metric = 'broadcasts' AND period = period
      LIMIT 1
    ), 0) INTO broadcasts;
  ELSIF cardinality(ids) > 0 THEN
    IF to_regclass('public.ai_answer_logs') IS NOT NULL THEN
      SELECT count(*) INTO ai_replies
      FROM public.ai_answer_logs
      WHERE user_id::text = ANY (ids) AND created_at >= month_start;
    END IF;
    IF to_regclass('public.broadcasts') IS NOT NULL THEN
      SELECT count(*) INTO broadcasts
      FROM public.broadcasts
      WHERE user_id::text = ANY (ids) AND created_at >= month_start;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'workspaces', workspaces,
    'channels', channels,
    'contacts', contacts,
    'aiReplies', ai_replies,
    'broadcasts', broadcasts,
    'seats', seats
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cyreax_dashboard_stats(text, text[], text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cyreax_median_first_response(text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cyreax_ai_handling(text, timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cyreax_billing_usage(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.cyreax_dashboard_stats(text, text[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cyreax_billing_usage(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cyreax_median_first_response(text, timestamptz, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.cyreax_ai_handling(text, timestamptz, timestamptz) TO service_role;

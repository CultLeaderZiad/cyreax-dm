-- Inbox conversation state. The inbox tabs ("Mine", "Unassigned", "Open") and the
-- Resolve / Assign / Snooze actions had no columns behind them, so they never
-- did anything. Additive and idempotent.
--
-- Rollback:
--   ALTER TABLE public.conversations DROP CONSTRAINT IF EXISTS conversations_status_check;
--   DROP INDEX IF EXISTS idx_conversations_user_status;
--   ALTER TABLE public.conversations DROP COLUMN IF EXISTS status, DROP COLUMN IF EXISTS snoozed_until,
--     DROP COLUMN IF EXISTS resolved_at, DROP COLUMN IF EXISTS assigned_to;

ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'open';
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS snoozed_until timestamptz;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
-- The workspace member (accounts.id) who owns the conversation; NULL = unassigned.
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS assigned_to uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'conversations_status_check') THEN
    ALTER TABLE public.conversations
      ADD CONSTRAINT conversations_status_check CHECK (status IN ('open', 'resolved', 'snoozed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_conversations_user_status ON public.conversations (user_id, status);

-- Customer profile picture shown in the inbox. An https URL (Instagram, Messenger)
-- or tg:<file_id> (Telegram, served through /api/inbox/avatar so the bot token never
-- appears in a URL). Meta picture URLs expire, so the app re-checks them.
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS recipient_avatar_url text;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS avatar_checked_at timestamptz;
-- (rollback: DROP COLUMN IF EXISTS recipient_avatar_url, avatar_checked_at)

-- Unread tracking: the last time the customer wrote, and the last time someone opened the thread.
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS last_inbound_at timestamptz;
ALTER TABLE public.conversations ADD COLUMN IF NOT EXISTS last_read_at timestamptz;
-- (rollback: DROP COLUMN IF EXISTS last_inbound_at, last_read_at)

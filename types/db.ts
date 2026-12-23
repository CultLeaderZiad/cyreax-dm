export interface Conversation {
    id: string
    user_id: string
    recipient_id: string
    recipient_username: string
    last_message_at: string
    last_message_preview?: string | null
    platform?: string | null
    bot_paused?: boolean
    /** Direction of the newest message; null when it could not be read. */
    last_message_direction?: "in" | "out" | null
    last_inbound_at?: string | null
    last_read_at?: string | null
    unread?: boolean
    /** open | resolved | snoozed (a snooze that has run out is reported as open) */
    status?: "open" | "resolved" | "snoozed" | null
    snoozed_until?: string | null
    /** accounts.id of the workspace member who owns it; null = unassigned */
    assigned_to?: string | null
    /** https URL, or tg:<file_id> for Telegram (load through avatarSrc) */
    recipient_avatar_url?: string | null
    created_at: string
    updated_at: string
}

export interface Message {
    id: string
    conversation_id: string
    user_id: string
    sender_id: string
    sender_username?: string
    content: string
    is_from_instagram: boolean
    direction?: "in" | "out" | null
    created_at: string
}

export interface IceBreaker {
    id: string
    user_id: string
    question: string
    response: string
    is_active: boolean
    created_at: string
}

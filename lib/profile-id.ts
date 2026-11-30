/**
 * Instagram and other profile ids are bigint and routinely exceed 2^53.
 * PostgREST sends those columns as JSON numbers, and JSON.parse rounds them,
 * so two tenants can collapse onto one id. Selects must cast to text, and
 * every filter must pass the original string.
 */

export function profileId(value: unknown): string {
  if (typeof value === "bigint") return value.toString()
  if (value == null) return ""
  return String(value)
}

/** Columns the app reads from public.users, with bigint ids as text. */
export const USER_PROFILE_SELECT = [
  "id::text",
  "account_id",
  "username",
  "email",
  "access_token",
  "token_expires_at",
  "business_account_id::text",
  "page_id",
  "created_at",
  "updated_at",
  "workspace_id",
  "plan",
  "trial_ends_at",
  "role",
  "ai_context",
  "ai_enabled",
  "bot_locale",
  "groq_auto_reply_enabled",
  "reconnect_required",
].join(", ")

const NARROW_USER_SELECT = "id::text, account_id, username, access_token, business_account_id::text, page_id, created_at, updated_at, workspace_id, plan, ai_context, bot_locale"

function stampIds(data: any) {
  const rows = Array.isArray(data) ? data : data ? [data] : []
  for (const row of rows) {
    if (!row || typeof row !== "object") continue
    if (row.id != null) row.id = profileId(row.id)
    if (row.business_account_id != null) row.business_account_id = profileId(row.business_account_id)
  }
  return data
}

/**
 * Runs a users select that asks for id::text. If a later column is missing
 * on an older database, retries with the smaller list that still casts id.
 */
export async function selectUsers(
  run: (columns: string) => Promise<{ data: any; error: any }>,
): Promise<{ data: any; error: any }> {
  let result = await run(USER_PROFILE_SELECT)
  if (result.error && /column|schema cache|Could not find/i.test(result.error.message || "")) {
    result = await run(NARROW_USER_SELECT)
  }
  if (!result.error && result.data) stampIds(result.data)
  return result
}

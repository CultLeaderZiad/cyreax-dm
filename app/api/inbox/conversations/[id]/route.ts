export const dynamic = "force-dynamic"

import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseBypassClient } from "@/lib/supabase-server"
import { requireSessionUser } from "@/lib/auth"

const MAX_SNOOZE_HOURS = 24 * 14

/**
 * PATCH /api/inbox/conversations/:id
 *   { status: "open" | "resolved" }            reopen or resolve
 *   { snoozeHours: 1..336 }                    hide until then; a new customer message reopens it
 *   { assignedTo: "me" | null | "<account id>" }  take it, release it, or give it to a workspace member
 *
 * DELETE removes the conversation and its messages. Everything is scoped to the
 * signed-in workspace profile, so another customer's conversation id is a 404.
 */
async function ownConversation(request: NextRequest, id: string) {
  const result = await requireSessionUser(request)
  if (result.response) return { response: result.response }
  const { user: account, igUser, workspace } = result
  const userId = igUser?.id || account.id
  const supabase = await getSupabaseBypassClient()
  const found = await supabase.from("conversations").select("id").eq("id", id).eq("user_id", userId).maybeSingle()
  if (!found.data) return { response: NextResponse.json({ error: "Conversation not found" }, { status: 404 }) }
  return { supabase, account, workspace, userId }
}

export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const own = await ownConversation(request, id)
  if ("response" in own && own.response) return own.response
  const { supabase, account, workspace } = own as Exclude<typeof own, { response: NextResponse }>

  const body = await request.json().catch(() => null)
  const patch: Record<string, unknown> = {}

  if (body?.status !== undefined) {
    if (body.status !== "open" && body.status !== "resolved") return NextResponse.json({ error: "Unknown status" }, { status: 400 })
    patch.status = body.status
    patch.snoozed_until = null
    patch.resolved_at = body.status === "resolved" ? new Date().toISOString() : null
  }

  if (body?.snoozeHours !== undefined) {
    const hours = Number(body.snoozeHours)
    if (!Number.isFinite(hours) || hours <= 0 || hours > MAX_SNOOZE_HOURS) return NextResponse.json({ error: "Snooze must be between 1 hour and 14 days" }, { status: 400 })
    patch.status = "snoozed"
    patch.snoozed_until = new Date(Date.now() + hours * 3_600_000).toISOString()
    patch.resolved_at = null
  }

  if (body?.assignedTo !== undefined) {
    if (body.assignedTo === null) patch.assigned_to = null
    else if (body.assignedTo === "me") patch.assigned_to = account.id
    else if (typeof body.assignedTo === "string" && /^[0-9a-f-]{36}$/i.test(body.assignedTo)) {
      const member = workspace?.id
        ? await supabase.from("workspace_members").select("account_id").eq("workspace_id", workspace.id).eq("account_id", body.assignedTo).maybeSingle()
        : { data: null }
      if (!member.data) return NextResponse.json({ error: "That person is not in this workspace" }, { status: 400 })
      patch.assigned_to = body.assignedTo
    } else return NextResponse.json({ error: "Unknown assignee" }, { status: 400 })
  }

  if (body?.markRead === true) patch.last_read_at = new Date().toISOString()

  if (!Object.keys(patch).length) return NextResponse.json({ error: "Nothing to change" }, { status: 400 })
  const { error } = await supabase.from("conversations").update(patch).eq("id", id)
  if (error) {
    if (/status|snoozed_until|resolved_at|assigned_to|last_read_at/i.test(error.message || "")) {
      return NextResponse.json({ error: "Conversation actions need the latest database update. Ask your admin to apply it.", migration_required: true }, { status: 503 })
    }
    console.error("[inbox] conversation patch failed:", error.message)
    return NextResponse.json({ error: "Could not update the conversation" }, { status: 500 })
  }
  return NextResponse.json({ ok: true, ...patch })
}

export async function DELETE(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params
  const own = await ownConversation(request, id)
  if ("response" in own && own.response) return own.response
  const { supabase } = own as Exclude<typeof own, { response: NextResponse }>
  await supabase.from("messages").delete().eq("conversation_id", id)
  const { error } = await supabase.from("conversations").delete().eq("id", id)
  if (error) {
    console.error("[inbox] conversation delete failed:", error.message)
    return NextResponse.json({ error: "Could not delete the conversation" }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}

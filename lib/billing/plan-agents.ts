/**
 * Agent names included in each plan.
 *
 * The pricing page used to embed `agents(name)` and filter `is_enabled`.
 * In production that select is a 400: `plan_agents.is_enabled` is not on every
 * database, and PostgREST returns 400 when it cannot see the agents foreign
 * key. The matrix is the row itself (Admin -> Plans inserts and deletes it).
 * When `is_enabled` does exist, a row switched off stays off.
 */
export async function loadPlanAgentNames(
  supabase: any,
): Promise<Array<{ plan_id: string; agents: { name: string } }>> {
  const flagged = await supabase.from("plan_agents").select("plan_id, agent_id, is_enabled")
  let rows: any[] = []
  if (flagged.error) {
    const plain = await supabase.from("plan_agents").select("plan_id, agent_id")
    if (plain.error) {
      console.error("[pricing] plan agents:", plain.error.code || "unavailable")
      return []
    }
    rows = plain.data || []
  } else {
    rows = (flagged.data || []).filter((row: any) => row.is_enabled !== false)
  }

  const ids = [...new Set(rows.map((row) => String(row.agent_id || "")).filter(Boolean))]
  if (ids.length === 0) return []
  const agents = await supabase.from("agents").select("id, name").in("id", ids)
  if (agents.error) {
    console.error("[pricing] agents:", agents.error.code || "unavailable")
    return []
  }
  const names = new Map((agents.data || []).map((agent: any) => [String(agent.id), agent.name]))
  return rows
    .map((row) => ({ plan_id: row.plan_id, agents: { name: names.get(String(row.agent_id)) } }))
    .filter((row): row is { plan_id: string; agents: { name: string } } => Boolean(row.agents.name))
}

import { readAnswers } from "@/lib/flows/answers"
import { findNode, isSafeWebhookUrl, triggerFromGraph } from "@/lib/flows/graph"
import type { FlowEdge, FlowGraph, FlowNode, FlowNodeType } from "@/lib/flows/types"

/** A way out of a step. `answer` ways carry the button's own words, the rest are named by the screen. */
export interface WayOut {
  handle: string
  kind: "next" | "answer" | "other" | "yes" | "no" | "extra"
  label?: string
}

const ENDS: FlowNodeType[] = ["handoff", "jump"]

export function waitsForAnswer(node: FlowNode): boolean {
  if (node.type !== "send_message") return false
  const answers = [...readAnswers(node.data.buttons), ...readAnswers(node.data.quickReplies)]
  return String(node.data.waitFor || (answers.length ? "button" : "none")) === "button"
}

export function waysOut(graph: FlowGraph, node: FlowNode): WayOut[] {
  if (ENDS.includes(node.type)) return []
  if (node.type === "condition") return [{ handle: "yes", kind: "yes" }, { handle: "no", kind: "no" }]
  const ways: WayOut[] = []
  if (waitsForAnswer(node)) {
    for (const answer of [...readAnswers(node.data.buttons), ...readAnswers(node.data.quickReplies)]) {
      if (!answer.url) ways.push({ handle: answer.payload, kind: "answer", label: answer.title })
    }
    if (!ways.length || edgeFrom(graph, node.id, "default")) ways.push({ handle: "default", kind: "other" })
  } else {
    ways.push({ handle: "default", kind: "next" })
  }
  // Ways made by older flows or the engine's special cases stay visible, so nothing is hidden or lost.
  for (const edge of graph.edges) {
    const handle = edge.sourceHandle || "default"
    if (edge.source === node.id && !ways.some((way) => way.handle === handle)) ways.push({ handle, kind: "extra", label: handle })
  }
  return ways
}

export function edgeFrom(graph: FlowGraph, source: string, handle: string): FlowEdge | null {
  return graph.edges.find((edge) => edge.source === source && (edge.sourceHandle || "default") === handle) || null
}

export function edgeId(source: string, handle: string, target: string) {
  return `e_${source}_${handle}_${target}`
}

export function connect(graph: FlowGraph, source: string, handle: string, target: string): FlowGraph {
  if (source === target) return graph
  const edges = graph.edges.filter((edge) => !(edge.source === source && (edge.sourceHandle || "default") === handle))
  return { ...graph, edges: [...edges, { id: edgeId(source, handle, target), source, target, sourceHandle: handle }] }
}

export function reachable(graph: FlowGraph, from?: string): Set<string> {
  const start = from || graph.nodes.find((node) => node.type === "trigger")?.id
  const seen = new Set<string>()
  const queue = start ? [start] : []
  while (queue.length) {
    const id = queue.pop() as string
    if (seen.has(id)) continue
    seen.add(id)
    const node = findNode(graph, id)
    if (node?.type === "jump" && node.data.targetId) queue.push(String(node.data.targetId))
    for (const edge of graph.edges) if (edge.source === id) queue.push(edge.target)
  }
  return seen
}

/** Put a new step on one way out of `source`. Whatever followed now follows the new step. */
export function insertAfter(graph: FlowGraph, source: string, handle: string, node: FlowNode): FlowGraph {
  const after = edgeFrom(graph, source, handle)
  let next = connect({ ...graph, nodes: [...graph.nodes, node] }, source, handle, node.id)
  if (after && !ENDS.includes(node.type)) {
    next = connect(next, node.id, node.type === "condition" ? "yes" : "default", after.target)
  }
  return next
}

/** Remove a step and join the step before it to the step after it. Side branches that nothing leads to any more go too. */
export function removeStep(graph: FlowGraph, id: string): { graph: FlowGraph; removed: string[] } {
  const node = findNode(graph, id)
  if (!node || node.type === "trigger") return { graph, removed: [] }
  const before = reachable(graph)
  const follow = waysOut(graph, node).map((way) => edgeFrom(graph, id, way.handle)).find(Boolean)
  let edges = graph.edges.filter((edge) => edge.source !== id)
  edges = follow && follow.target !== id
    ? edges.map((edge) => (edge.target === id ? { ...edge, target: follow.target, id: edgeId(edge.source, edge.sourceHandle || "default", follow.target) } : edge))
    : edges.filter((edge) => edge.target !== id)
  edges = edges.filter((edge) => edge.source !== edge.target)
  const nodes = graph.nodes
    .filter((item) => item.id !== id)
    .map((item) => (item.type === "jump" && item.data.targetId === id ? { ...item, data: { ...item.data, targetId: follow?.target || "" } } : item))
  const after = reachable({ nodes, edges })
  const gone = new Set(nodes.filter((item) => before.has(item.id) && !after.has(item.id)).map((item) => item.id))
  return {
    graph: {
      nodes: nodes.filter((item) => !gone.has(item.id)),
      edges: edges.filter((edge) => !gone.has(edge.source) && !gone.has(edge.target)),
    },
    removed: [id, ...gone],
  }
}

/** Taking an answer off a message also takes its way out; the steps behind it go when nothing else leads there. */
export function removeAnswer(graph: FlowGraph, nodeId: string, payload: string): { graph: FlowGraph; removed: string[] } {
  const before = reachable(graph)
  const nodes = graph.nodes.map((node) => {
    if (node.id !== nodeId) return node
    const drop = (list: unknown) => (Array.isArray(list) ? list.filter((row) => String(row?.payload || row?.title) !== payload) : [])
    const data: Record<string, unknown> = { ...node.data, buttons: drop(node.data.buttons), quickReplies: drop(node.data.quickReplies) }
    return { ...node, data: { ...data, waitFor: waitKindFor(data) } }
  })
  const edges = graph.edges.filter((edge) => !(edge.source === nodeId && edge.sourceHandle === payload))
  const after = reachable({ nodes, edges })
  const gone = new Set(nodes.filter((item) => before.has(item.id) && !after.has(item.id)).map((item) => item.id))
  return {
    graph: { nodes: nodes.filter((item) => !gone.has(item.id)), edges: edges.filter((edge) => !gone.has(edge.source) && !gone.has(edge.target)) },
    removed: [...gone],
  }
}

/** A message with answers has to stop and wait for one, otherwise its buttons lead nowhere. */
export function waitKindFor(data: Record<string, unknown>): string {
  const answers = [...readAnswers(data.buttons), ...readAnswers(data.quickReplies)].filter((answer) => !answer.url)
  if (answers.length) return "button"
  return data.waitFor === "reply" ? "reply" : "none"
}

export const STEP_WIDTH = 248
const COLUMN = STEP_WIDTH + 44

function stepHeight(graph: FlowGraph, node: FlowNode) {
  const ways = waysOut(graph, node).filter((way) => way.kind !== "next").length
  return 132 + (ways ? 14 + ways * 34 : 0)
}

/** Top to bottom, one column per branch. */
export function arrange(graph: FlowGraph): FlowGraph {
  const place = new Map<string, { x: number; y: number }>()
  let column = 0
  const visit = (id: string, y: number): number => {
    const node = findNode(graph, id)
    if (!node || place.has(id)) return -1
    place.set(id, { x: 0, y })
    const below = y + stepHeight(graph, node) + 40
    const kids = waysOut(graph, node)
      .map((way) => edgeFrom(graph, id, way.handle)?.target)
      .filter((target): target is string => Boolean(target))
      .map((target) => visit(target, below))
      .filter((x) => x >= 0)
    const x = kids.length ? (kids[0] + kids[kids.length - 1]) / 2 : column++ * COLUMN
    place.set(id, { x, y })
    return x
  }
  const trigger = graph.nodes.find((node) => node.type === "trigger")
  if (trigger) visit(trigger.id, 0)
  for (const node of graph.nodes) if (!place.has(node.id)) visit(node.id, 0)
  return { ...graph, nodes: graph.nodes.map((node) => ({ ...node, position: place.get(node.id) || node.position })) }
}

export type GapCode = "keywords" | "refCode" | "nothingNext" | "text" | "blank" | "answer" | "variants" | "url" | "tag" | "goal" | "target" | "loose"

export interface Gap {
  nodeId: string
  code: GapCode
  handle?: string
  label?: string
}

/** What still has to be filled in, in the order a customer would meet it. */
export function findGaps(graph: FlowGraph): Gap[] {
  const gaps: Gap[] = []
  const seen = reachable(graph)
  const ordered = [...seen].map((id) => findNode(graph, id)).filter((node): node is FlowNode => Boolean(node))
  for (const node of ordered) {
    const data = node.data
    if (node.type === "trigger") {
      const trigger = triggerFromGraph(graph)
      const everything = trigger.match === "reply_all"
      if ((trigger.type === "keyword_dm" || trigger.type === "comment" || trigger.type === "order_status") && !everything && !String(trigger.keywords || "").trim()) gaps.push({ nodeId: node.id, code: "keywords" })
      if (trigger.type === "ice_breaker" && !String(trigger.question || trigger.keywords || "").trim()) gaps.push({ nodeId: node.id, code: "keywords" })
      if (trigger.type === "ref" && !String(trigger.refCode || "").trim()) gaps.push({ nodeId: node.id, code: "refCode" })
      if (!edgeFrom(graph, node.id, "default")) gaps.push({ nodeId: node.id, code: "nothingNext" })
    }
    if (node.type === "send_message") {
      const media = data.media as { url?: string } | null | undefined
      if (!String(data.text || data.message || "").trim() && !media?.url && !data.templateName) gaps.push({ nodeId: node.id, code: "text" })
      // Templates mark what only the shop knows as [write the price]; never send that to a customer.
      else if (/\[[^\]\n]{3,}\](?!\()/.test(String(data.text || data.message || ""))) gaps.push({ nodeId: node.id, code: "blank" })
      for (const way of waysOut(graph, node)) {
        if (way.kind === "answer" && !edgeFrom(graph, node.id, way.handle) && !edgeFrom(graph, node.id, "default")) gaps.push({ nodeId: node.id, code: "answer", handle: way.handle, label: way.label })
      }
    }
    if (node.type === "public_reply" && !(Array.isArray(data.variants) && data.variants.some((line) => String(line).trim()))) gaps.push({ nodeId: node.id, code: "variants" })
    if (node.type === "webhook" && !isSafeWebhookUrl(String(data.url || ""))) gaps.push({ nodeId: node.id, code: "url" })
    if ((node.type === "add_tag" || node.type === "remove_tag") && !(Array.isArray(data.tags) && data.tags.length)) gaps.push({ nodeId: node.id, code: "tag" })
    if (node.type === "ai_agent" && !String(data.goal || data.prompt || "").trim()) gaps.push({ nodeId: node.id, code: "goal" })
    if (node.type === "jump" && !findNode(graph, String(data.targetId || ""))) gaps.push({ nodeId: node.id, code: "target" })
  }
  for (const node of graph.nodes) if (!seen.has(node.id)) gaps.push({ nodeId: node.id, code: "loose" })
  return gaps
}

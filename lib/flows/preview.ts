import { matchTypedAnswer, readAnswers } from "@/lib/flows/answers"
import { edgeFrom, waitsForAnswer } from "@/lib/flows/edit"
import { findNode, triggerFromGraph } from "@/lib/flows/graph"
import type { FlowGraph, FlowNode, FlowTrigger } from "@/lib/flows/types"

export type PreviewLine =
  | { kind: "start"; nodeId: string; trigger: FlowTrigger; word: string }
  | { kind: "step"; nodeId: string; node: FlowNode; picked?: string; waiting?: "answer" | "reply" | "condition" }
  | { kind: "customer"; nodeId: string; text: string }
  | { kind: "stopped"; nodeId: string; reason: "end" | "unanswered" | "unmatched"; label?: string }

/** The customer's moves so far: a tapped answer, typed words, or which side of a condition to look at. */
export type PreviewMove = { tap: string } | { type: string }

export function firstWord(trigger: FlowTrigger): string {
  return String(trigger.question || trigger.keywords || "").split(",")[0].trim()
}

/** Walk the flow as a customer would. Nothing is sent. */
export function playFlow(graph: FlowGraph, moves: PreviewMove[]): PreviewLine[] {
  const lines: PreviewLine[] = []
  const start = graph.nodes.find((node) => node.type === "trigger")
  if (!start) return lines
  const trigger = triggerFromGraph(graph)
  lines.push({ kind: "start", nodeId: start.id, trigger, word: firstWord(trigger) })
  const queue = [...moves]
  let at = edgeFrom(graph, start.id, "default")?.target || null
  let last = start.id
  for (let steps = 0; at && steps < 40; steps += 1) {
    const node: FlowNode | null = findNode(graph, at)
    if (!node) break
    last = node.id
    if (node.type === "jump") {
      at = String(node.data.targetId || "") || null
      continue
    }
    if (node.type === "condition") {
      const move = queue.shift()
      const side = move && "tap" in move ? move.tap : null
      lines.push({ kind: "step", nodeId: node.id, node, picked: side || undefined, waiting: "condition" })
      if (!side) return lines
      at = edgeFrom(graph, node.id, side)?.target || null
      continue
    }
    if (waitsForAnswer(node) || node.data.waitFor === "reply") {
      const open = node.data.waitFor === "reply"
      const move = queue.shift()
      if (!move) {
        lines.push({ kind: "step", nodeId: node.id, node, waiting: open ? "reply" : "answer" })
        return lines
      }
      const answers = [...readAnswers(node.data.buttons), ...readAnswers(node.data.quickReplies)]
      const typed = "type" in move ? move.type : ""
      const payload: string | null = "tap" in move ? move.tap : open ? "default" : matchTypedAnswer(node.data, typed)
      const answer = answers.find((item) => item.payload === payload)
      lines.push({ kind: "step", nodeId: node.id, node, picked: "tap" in move ? move.tap : undefined, waiting: open ? "reply" : "answer" })
      lines.push({ kind: "customer", nodeId: node.id, text: typed || answer?.title || String(payload || "") })
      if (!payload) {
        lines.push({ kind: "stopped", nodeId: node.id, reason: "unmatched" })
        return lines
      }
      at = (edgeFrom(graph, node.id, payload) || edgeFrom(graph, node.id, "default"))?.target || null
      if (!at) {
        lines.push({ kind: "stopped", nodeId: node.id, reason: "unanswered", label: answer?.title || typed })
        return lines
      }
      continue
    }
    lines.push({ kind: "step", nodeId: node.id, node })
    if (node.type === "handoff") return lines
    at = edgeFrom(graph, node.id, "default")?.target || null
  }
  lines.push({ kind: "stopped", nodeId: last, reason: "end" })
  return lines
}

/** The moves that lead to a step, so opening a step shows the conversation up to it. */
export function movesTo(graph: FlowGraph, target: string): PreviewMove[] {
  const start = graph.nodes.find((node) => node.type === "trigger")
  const queue: Array<{ id: string; moves: PreviewMove[] }> = start ? [{ id: start.id, moves: [] }] : []
  const seen = new Set<string>()
  while (queue.length) {
    const { id, moves } = queue.shift() as { id: string; moves: PreviewMove[] }
    if (id === target) return moves
    if (seen.has(id)) continue
    seen.add(id)
    const node = findNode(graph, id)
    if (!node) continue
    if (node.type === "jump") queue.push({ id: String(node.data.targetId || ""), moves })
    const answers = node.type === "send_message" ? [...readAnswers(node.data.buttons), ...readAnswers(node.data.quickReplies)] : []
    for (const edge of graph.edges) {
      if (edge.source !== id) continue
      const handle = edge.sourceHandle || "default"
      if (node.type === "condition") queue.push({ id: edge.target, moves: [...moves, { tap: handle }] })
      else if (node.data.waitFor === "reply" || waitsForAnswer(node)) {
        const answer = answers.find((item) => item.payload === handle)
        const word = (answer?.keywords || "").split(",")[0].trim() || answer?.title || "…"
        queue.push({ id: edge.target, moves: [...moves, answer && !answer.typedOnly ? { tap: handle } : { type: word }] })
      } else queue.push({ id: edge.target, moves })
    }
  }
  return []
}

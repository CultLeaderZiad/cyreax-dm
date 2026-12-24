"use client"

import { createContext, useContext } from "react"
import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath, Handle, Position, type EdgeProps, type NodeProps } from "@xyflow/react"
import { Plus, TriangleAlert } from "lucide-react"
import { edgeFrom, waysOut, type Gap, type WayOut } from "@/lib/flows/edit"
import { findNode } from "@/lib/flows/graph"
import { FLOW_NODE_TYPES, type FlowGraph, type FlowNode, type FlowNodeType } from "@/lib/flows/types"
import { stepText, useFlowCopy, type FlowCopy } from "./copy"
import { STEP_ICONS, STEP_TONE } from "./steps"
import s from "./flow.module.css"

export interface FlowBoard {
  graph: FlowGraph
  gaps: Gap[]
  stats: Map<string, { runs: number; clicks: number }>
  /** Open the "add a step" menu for one way out of a step. */
  onAdd: (source: string, handle: string) => void
}

export const FlowBoardContext = createContext<FlowBoard | null>(null)

export function gapText(gap: Gap, copy: FlowCopy) {
  return copy.gaps[gap.code].replace("{label}", gap.label || "")
}

export function wayName(way: WayOut, copy: FlowCopy) {
  if (way.kind === "yes") return copy.yes
  if (way.kind === "no") return copy.no
  if (way.kind === "other") return copy.addOther
  return way.label || ""
}

export function StepFace({ node, missing, stats }: { node: FlowNode; missing?: string; stats?: { runs: number; clicks: number } }) {
  const { copy } = useFlowCopy()
  const Icon = STEP_ICONS[node.type]
  const start = node.type === "trigger" ? (node.data.trigger as { type?: keyof FlowCopy["starts"] } | undefined)?.type : undefined
  const text = stepText(node, copy)
  return (
    <span className={s.face}>
      <span className={s.tile} data-tone={STEP_TONE[node.type]}><Icon aria-hidden="true" /></span>
      <span className={s.faceText}>
        <b>{start ? copy.starts[start]?.name : copy.kinds[node.type].name}</b>
        {text && <span dir="auto">{text}</span>}
        {missing && <em><TriangleAlert aria-hidden="true" />{missing}</em>}
        {stats && (stats.runs > 0 || stats.clicks > 0) && <small>{copy.runs(stats.runs)}{stats.clicks ? `, ${copy.clicks(stats.clicks)}` : ""}</small>}
      </span>
    </span>
  )
}

function GraphStep({ id, selected }: NodeProps) {
  const board = useContext(FlowBoardContext)
  const { copy } = useFlowCopy()
  const node = board && findNode(board.graph, id)
  if (!board || !node) return null
  const gap = board.gaps.find((item) => item.nodeId === id && item.code !== "nothingNext" && item.code !== "answer")
  const ways = waysOut(board.graph, node)
  const branches = ways.some((way) => way.kind !== "next")
  return (
    <div className={s.node} data-selected={selected || undefined}>
      {node.type !== "trigger" && <Handle type="target" position={Position.Top} className={s.dot} />}
      <StepFace node={node} missing={gap && gapText(gap, copy)} stats={board.stats.get(id)} />
      {branches && (
        <div className={s.ways}>
          {ways.map((way) => {
            const open = !edgeFrom(board.graph, id, way.handle)
            return (
              <div key={way.handle} className={s.way}>
                <span dir="auto">{wayName(way, copy)}</span>
                {open && <button type="button" className="nodrag" aria-label={copy.addAnswerStep(wayName(way, copy))} onClick={(event) => { event.stopPropagation(); board.onAdd(id, way.handle) }}><Plus /></button>}
                <Handle type="source" id={way.handle} position={Position.Bottom} className={s.wayDot} />
              </div>
            )
          })}
        </div>
      )}
      {!branches && ways.map((way) => (
        <div key={way.handle}>
          <Handle type="source" id={way.handle} position={Position.Bottom} className={s.dot} />
          {!edgeFrom(board.graph, id, way.handle) && (
            <button type="button" className={`${s.addDot} ${s.addEnd} nodrag`} aria-label={copy.addStep} onClick={(event) => { event.stopPropagation(); board.onAdd(id, way.handle) }}><Plus /></button>
          )}
        </div>
      ))}
    </div>
  )
}

export const flowNodeTypes = Object.fromEntries(FLOW_NODE_TYPES.map((type) => [type, GraphStep])) as Record<FlowNodeType, typeof GraphStep>

function GraphLine({ id, source, sourceHandleId, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, selected }: EdgeProps) {
  const board = useContext(FlowBoardContext)
  const { copy } = useFlowCopy()
  const [path] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 14 })
  return (
    <>
      <BaseEdge id={id} path={path} className={s.line} style={selected ? { stroke: "var(--gold)" } : undefined} />
      <EdgeLabelRenderer>
        <button
          type="button"
          className={`${s.addDot} nodrag nopan`}
          style={{ transform: `translate(-50%, -50%) translate(${targetX}px, ${targetY - 24}px)` }}
          aria-label={copy.addHere}
          onClick={() => board?.onAdd(source, sourceHandleId || "default")}
        >
          <Plus />
        </button>
      </EdgeLabelRenderer>
    </>
  )
}

export const flowEdgeTypes = { step: GraphLine }

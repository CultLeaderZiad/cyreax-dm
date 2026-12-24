"use client"

import { useState, type ReactNode } from "react"
import { CornerDownRight, Plus } from "lucide-react"
import { edgeFrom, reachable, waysOut } from "@/lib/flows/edit"
import { findNode } from "@/lib/flows/graph"
import { StepFace, gapText, wayName, type FlowBoard } from "./FlowNodes"
import { useFlowCopy } from "./copy"
import s from "./flow.module.css"

/** The same flow for a phone: steps under each other. A step with several answers shows one path at a time. */
export function FlowSteps({ board, onOpen, foot }: { board: FlowBoard; onOpen: (id: string) => void; foot?: ReactNode }) {
  const { copy } = useFlowCopy()
  const { graph, gaps, stats, onAdd } = board
  const [paths, setPaths] = useState<Record<string, string>>({})
  const rows: ReactNode[] = []
  const shown = new Set<string>()

  const plus = (source: string, handle: string, label: string, wide = false) => (
    <div key={`${source}-${handle}-plus`} className={s.join}>
      <button type="button" className={wide ? s.addWide : s.addRound} aria-label={wide ? undefined : label} onClick={() => onAdd(source, handle)}><Plus aria-hidden="true" />{wide && label}</button>
    </div>
  )

  const walk = (first: string | undefined) => {
    let at = first
    while (at) {
      const node = findNode(graph, at)
      if (!node) return
      if (shown.has(at)) {
        rows.push(<p key={`${at}-again`} className={s.again}><CornerDownRight aria-hidden="true" />{copy.joins(copy.kinds[node.type].name)}</p>)
        return
      }
      shown.add(at)
      const id = at
      const ways = waysOut(graph, node)
      const branches = ways.some((way) => way.kind !== "next")
      const path = ways.find((way) => way.handle === paths[id]) || ways[0]
      const gap = gaps.find((item) => item.nodeId === id && item.code !== "nothingNext" && item.code !== "answer")
      rows.push(
        <div key={id} className={s.step}>
          <button type="button" className={s.stepOpen} onClick={() => onOpen(id)}>
            <StepFace node={node} missing={gap && gapText(gap, copy)} stats={stats.get(id)} />
            <span className={s.stepEdit}>{copy.editStep}</span>
          </button>
          {branches && (
            <div className={s.paths}>
              {ways.map((way) => (
                <button key={way.handle} type="button" aria-pressed={way.handle === path?.handle} data-open={!edgeFrom(graph, id, way.handle) || undefined} onClick={() => setPaths((current) => ({ ...current, [id]: way.handle }))}>
                  <span dir="auto">{wayName(way, copy)}</span>
                </button>
              ))}
            </div>
          )}
        </div>,
      )
      if (!path) return
      const edge = edgeFrom(graph, id, path.handle)
      if (!edge) {
        rows.push(plus(id, path.handle, path.kind === "answer" ? copy.addAnswerStep(path.label || "") : copy.addStep, true))
        return
      }
      rows.push(plus(id, path.handle, copy.addHere))
      at = edge.target
    }
  }

  walk(graph.nodes.find((node) => node.type === "trigger")?.id)
  const linked = reachable(graph)
  const loose = graph.nodes.filter((node) => !linked.has(node.id))

  return (
    <div className={s.list}>
      {rows}
      {loose.length > 0 && (
        <>
          <h2 className={s.looseTitle}>{copy.separate}</h2>
          {loose.map((node) => <div key={node.id} className={s.step}><button type="button" className={s.stepOpen} onClick={() => onOpen(node.id)}><StepFace node={node} /><span className={s.stepEdit}>{copy.editStep}</span></button></div>)}
        </>
      )}
      {foot && <div className={s.foot}>{foot}</div>}
    </div>
  )
}

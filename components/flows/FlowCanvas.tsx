"use client"

import Link from "next/link"
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Background, Controls, ReactFlow, useNodesState, type Connection, type Edge, type Node, type ReactFlowInstance } from "@xyflow/react"
import "@xyflow/react/dist/style.css"
import { ArrowLeft, ArrowRight, Check, CircleHelp, ListTree, Play, Trash2, Undo2, WandSparkles, X } from "lucide-react"
import { toast } from "sonner"
import { ChannelBadge } from "@/components/ui/ChannelBadge"
import { arrange, connect, edgeFrom, edgeId, findGaps, insertAfter, removeAnswer, removeStep, STEP_WIDTH, waysOut } from "@/lib/flows/edit"
import { channelCapabilities, findNode, triggerFromGraph } from "@/lib/flows/graph"
import type { FlowGraph, FlowNodeType } from "@/lib/flows/types"
import { FlowBoardContext, flowEdgeTypes, flowNodeTypes, gapText, wayName, type FlowBoard } from "./FlowNodes"
import { FlowPreview } from "./FlowPreview"
import { FlowSteps } from "./FlowSteps"
import { Sheet } from "./Sheet"
import { StepEditor } from "./StepEditor"
import { useFlowCopy } from "./copy"
import { newStepData, STEP_GROUPS, STEP_ICONS, STEP_TONE } from "./steps"
import { NARROW, useNarrow } from "./use-narrow"
import s from "./flow.module.css"

const GUIDE_KEY = "cyreax-flow-guide-hidden"
/** Random step id; generated in event handlers only, never during render. */
function newStepId(type: string) {
  return `${type}_${Math.random().toString(36).slice(2, 8)}`
}

/** Older flows can have steps stacked on one spot; those are arranged once when the flow opens. */
function opening(graph: FlowGraph): FlowGraph {
  const spots = new Set(graph.nodes.map((node) => `${Math.round((node.position?.x || 0) / 60)}:${Math.round((node.position?.y || 0) / 60)}`))
  return spots.size < graph.nodes.length ? arrange(graph) : graph
}

export default function FlowCanvas({
  flowId,
  name,
  channel,
  status,
  graph: initial,
  stats,
  performance,
  onSaved,
}: {
  flowId: string
  name: string
  channel: string
  status: string
  graph: FlowGraph
  stats: Array<{ node_id: string; runs: number; clicks: number }>
  performance: { runs: number; waiting: number; completed: number; clicks: number }
  onSaved: () => void
}) {
  const { copy, rtl } = useFlowCopy()
  const narrow = useNarrow()
  const [graph, setGraph] = useState<FlowGraph>(() => opening(initial))
  const [title, setTitle] = useState(name)
  const [past, setPast] = useState<FlowGraph[]>([])
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<string | null>(() => (typeof window !== "undefined" && window.matchMedia(NARROW).matches ? null : initial.nodes[0]?.id || null))
  const [adding, setAdding] = useState<{ source: string; handle: string } | null>(null)
  const [helping, setHelping] = useState(false)
  const [tryAt, setTryAt] = useState<string | null>(null)
  const [trying, setTrying] = useState(false)
  const [guide, setGuide] = useState(() => typeof window === "undefined" || window.localStorage.getItem(GUIDE_KEY) !== "1")
  const flow = useRef<ReactFlowInstance | null>(null)
  const editing = useRef<string | null>(null)

  const gaps = useMemo(() => findGaps(graph), [graph])
  const node = findNode(graph, selected)

  /** Every change to the flow goes through here, so each one can be undone. Typing in one field counts as one change. */
  const change = useCallback((next: FlowGraph, field: string | null = null) => {
    if (!field || editing.current !== field) setPast((list) => [...list.slice(-40), graph])
    editing.current = field
    setGraph(next)
    setDirty(true)
  }, [graph])

  const undo = useCallback(() => {
    const before = past[past.length - 1]
    if (!before) return
    editing.current = null
    setGraph(before)
    setPast((list) => list.slice(0, -1))
    setDirty(true)
  }, [past])

  const reframe = () => requestAnimationFrame(() => requestAnimationFrame(() => flow.current?.fitView({ padding: 0.18, maxZoom: 1, duration: 250 })))

  function addStep(type: FlowNodeType) {
    if (!adding) return
    const id = newStepId(type)
    change(arrange(insertAfter(graph, adding.source, adding.handle, { id, type, position: { x: 0, y: 0 }, data: newStepData(type) })))
    setAdding(null)
    setSelected(id)
    reframe()
  }

  const deleteStep = useCallback((id: string) => {
    const result = removeStep(graph, id)
    if (!result.removed.length) return
    change(result.graph)
    setSelected(null)
    toast(copy.deleted(result.removed.length), {
      action: { label: copy.undo, onClick: () => { setGraph(graph); setPast((list) => list.slice(0, -1)); toast(copy.undone) } },
    })
  }, [change, copy, graph])

  function openAnswer(payload: string) {
    if (!node) return
    const target = edgeFrom(graph, node.id, payload)?.target
    if (target) return setSelected(target)
    const id = newStepId("send_message")
    change(arrange(insertAfter(graph, node.id, payload, { id, type: "send_message", position: { x: 0, y: 0 }, data: newStepData("send_message") })))
    setSelected(id)
    reframe()
  }

  function dropAnswer(payload: string) {
    if (!node) return
    const result = removeAnswer(graph, node.id, payload)
    change(result.graph)
    if (result.removed.length) toast(copy.deleted(result.removed.length))
  }

  async function save(publish: boolean) {
    setBusy(true)
    try {
      const saved = await fetch(`/api/flows/${flowId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: title, channel, graph }),
      })
      const problem = async (response: Response) => String((await response.json().catch(() => ({})))?.error || "")
      if (!saved.ok) return void toast.error(copy.saveFailed, { description: await problem(saved) })
      setDirty(false)
      if (publish) {
        const published = await fetch(`/api/flows/${flowId}/publish`, { method: "POST" })
        if (!published.ok) return void toast.error(copy.publishFailed, { description: await problem(published) })
        const bot = channel === "telegram" ? await fetch("/api/telegram/test").then((response) => response.json(), () => null) : null
        toast.success(copy.published, bot?.bot && !bot.problem ? { description: copy.tryBot, action: { label: copy.openBot, onClick: () => window.open(`https://t.me/${bot.bot}`, "_blank", "noreferrer") }, duration: 15000 } : bot?.problem ? { description: copy.botProblem, duration: 15000 } : undefined)
      }
      onSaved()
    } catch {
      toast.error(copy.saveFailed)
    } finally {
      setBusy(false)
    }
  }

  function tryPublish() {
    const first = gaps[0]
    if (!first) return void save(true)
    toast(copy.leftToDo(gaps.length), { description: gapText(first, copy) })
    goToGap()
  }

  function goToGap() {
    const first = gaps[0]
    if (!first) return
    if (first.code === "nothingNext") return setAdding({ source: first.nodeId, handle: "default" })
    if (first.code === "answer" && first.handle) return setAdding({ source: first.nodeId, handle: first.handle })
    setTrying(false)
    setSelected(first.nodeId)
  }

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (target.closest("input, textarea, select, dialog, [contenteditable]")) return
      if ((event.key === "Delete" || event.key === "Backspace") && selected && !narrow) {
        event.preventDefault()
        deleteStep(selected)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z" && !event.shiftKey) {
        event.preventDefault()
        undo()
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [deleteStep, narrow, selected, undo])

  const board: FlowBoard = useMemo(
    () => ({ graph, gaps, stats: new Map(stats.map((row) => [row.node_id, row])), onAdd: (source, handle) => setAdding({ source, handle }) }),
    [graph, gaps, stats],
  )

  const has = (...codes: string[]) => gaps.some((gap) => codes.includes(gap.code))
  const progress = [!has("keywords", "refCode"), !has("nothingNext", "text", "blank", "variants", "goal", "url", "tag"), !has("nothingNext", "answer", "target", "loose"), status === "live" && !dirty]
  const current = progress.findIndex((done) => !done)
  const Back = rtl ? ArrowRight : ArrowLeft
  const editor = node && (
    <div key={node.id} className={s.editor}>
      <StepEditor
        graph={graph}
        node={node}
        channel={channel}
        onChange={(data) => change({ ...graph, nodes: graph.nodes.map((item) => (item.id === node.id ? { ...item, data: { ...item.data, ...data } } : item)) }, `${node.id}:${Object.keys(data).join()}`)}
        onRemoveAnswer={dropAnswer}
        onAnswer={openAnswer}
      />
      {node.type !== "trigger" && <button type="button" className={s.delete} onClick={() => deleteStep(node.id)}><Trash2 aria-hidden="true" />{copy.deleteStep}</button>}
    </div>
  )
  const results = performance.runs > 0 && (
    <p className={s.resultLine}>
      {copy.results.map(([key, label]) => <span key={key}><b>{performance[key]}</b> {label}</span>)}
    </p>
  )
  const stateText = busy ? copy.saving : dirty ? copy.unsaved : copy.saved

  const view = (
    <FlowBoardContext.Provider value={board}>
      <div className={s.shell}>
        <header className={s.bar}>
          <Link href="/dashboard/flows" className={s.icon} aria-label={copy.back} onClick={(event) => { if (dirty && !window.confirm(copy.leave)) event.preventDefault() }}><Back /></Link>
          <ChannelBadge channel={channel} size="md" />
          <div className={s.name}>
            <h1><input value={title} aria-label={copy.nameLabel} dir="auto" onChange={(event) => { setTitle(event.target.value); setDirty(true) }} /></h1>
            <p role="status"><b data-live={status === "live" || undefined}>{status === "live" ? copy.live : copy.draft}</b> {stateText}</p>
          </div>
          <button type="button" className={s.icon} aria-label={copy.undo} title={copy.undo} disabled={!past.length} onClick={undo}><Undo2 /></button>
          <button type="button" className={`${s.button} ${s.saveButton}`} disabled={busy || !dirty} onClick={() => save(false)}>{copy.save}</button>
          <button type="button" className={`${s.button} ${s.primary}`} disabled={busy} onClick={tryPublish}>{copy.publish}</button>
        </header>

        {guide && (
          <section className={s.guide} aria-label={copy.guideTitle}>
            <ol>
              {copy.guide.map((label, index) => (
                <li key={label} data-done={progress[index] || undefined} aria-current={index === current ? "step" : undefined}>
                  <i>{progress[index] ? <Check aria-hidden="true" /> : index + 1}</i>{label}
                </li>
              ))}
            </ol>
            <button type="button" className={s.nextUp} onClick={goToGap} disabled={!gaps.length}>
              {gaps.length ? <><span>{copy.guideNext}</span> <b>{gapText(gaps[0], copy)}</b></> : copy.guideReady}
            </button>
            <button type="button" className={s.button} onClick={() => setHelping(true)}><CircleHelp aria-hidden="true" />{copy.howItWorks}</button>
            <button type="button" className={s.icon} aria-label={copy.close} onClick={() => { setGuide(false); window.localStorage.setItem(GUIDE_KEY, "1") }}><X /></button>
          </section>
        )}

        {narrow ? (
          <>
            {trying ? <FlowPreview key={tryAt} graph={graph} channel={channel} selected={tryAt} framed={false} /> : <FlowSteps board={board} onOpen={setSelected} foot={results} />}
            <nav className={s.tabs} aria-label={title}>
              <button type="button" aria-pressed={!trying} onClick={() => setTrying(false)}><ListTree aria-hidden="true" />{copy.steps}</button>
              <button type="button" aria-pressed={trying} onClick={() => { setTryAt(null); setTrying(true) }}><Play aria-hidden="true" />{copy.tryIt}</button>
              {dirty && <button type="button" disabled={busy} onClick={() => save(false)}><Check aria-hidden="true" />{copy.save}</button>}
            </nav>
            <Sheet open={Boolean(node)} title={node ? copy.kinds[node.type].name : ""} close={copy.done} onClose={() => setSelected(null)} full>
              {node && <button type="button" className={`${s.button} ${s.seeIt}`} onClick={() => { setTryAt(node.id); setTrying(true); setSelected(null) }}><Play aria-hidden="true" />{copy.seeStep}</button>}
              {editor}
            </Sheet>
          </>
        ) : (
          <div className={s.work}>
            <aside className={s.side} aria-label={node ? copy.kinds[node.type].name : copy.selectStep}>
              {node ? <><h2>{copy.kinds[node.type].name}</h2>{editor}</> : <p className={s.hint}>{copy.selectStep}</p>}
            </aside>
            <GraphView graph={graph} selected={selected} rtl={rtl} onSelect={setSelected} onChange={change} onReady={(instance) => { flow.current = instance }}>
              {results && <div className={s.results}>{results}</div>}
              <div className={s.tools}>
                <button type="button" className={s.button} onClick={() => { change(arrange(graph)); reframe() }}><WandSparkles aria-hidden="true" />{copy.tidy}</button>
                {!guide && <button type="button" className={s.button} onClick={() => setHelping(true)}><CircleHelp aria-hidden="true" />{copy.howItWorks}</button>}
                {node && node.type !== "trigger" && <button type="button" className={`${s.button} ${s.danger}`} onClick={() => deleteStep(node.id)}><Trash2 aria-hidden="true" />{copy.deleteStep}</button>}
              </div>
            </GraphView>
            <aside className={s.phoneSide} aria-label={copy.seen}><FlowPreview graph={graph} channel={channel} selected={selected} framed /></aside>
          </div>
        )}

        <Sheet open={Boolean(adding)} title={adding ? addingTitle() : ""} close={copy.close} onClose={() => setAdding(null)}>
          {adding && STEP_GROUPS.map((types, index) => {
            const offered = types.filter(canAdd)
            return offered.length > 0 && (
              <section key={copy.groups[index]} className={s.group}>
                <h3>{copy.groups[index]}</h3>
                <div>
                  {offered.map((type) => {
                    const Icon = STEP_ICONS[type]
                    return (
                      <button key={type} type="button" onClick={() => addStep(type)}>
                        <span className={s.tile} data-tone={STEP_TONE[type]}><Icon aria-hidden="true" /></span>
                        <span><b>{copy.kinds[type].name}</b><small>{copy.kinds[type].hint}</small></span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </Sheet>

        <Sheet open={helping} title={copy.howItWorks} close={copy.done} onClose={() => { setHelping(false); setGuide(true); window.localStorage.removeItem(GUIDE_KEY) }}>
          <ol className={s.help}>{copy.help.map(([head, text], index) => <li key={head}><i>{index + 1}</i><div><h3>{head}</h3><p>{text}</p></div></li>)}</ol>
          <p className={s.hint}>{copy.helpDelete}</p>
        </Sheet>
      </div>
    </FlowBoardContext.Provider>
  )
  // On a phone the editor covers the whole screen, above the app's own bars.
  return narrow ? createPortal(view, document.body) : view

  function addingTitle() {
    const source = adding && findNode(graph, adding.source)
    const way = source && waysOut(graph, source).find((item) => item.handle === adding.handle)
    return way && way.kind !== "next" ? copy.whatNextAfter(wayName(way, copy)) : copy.whatNext
  }

  /** Only offer steps that can work here: a comment reply needs a comment, and ending steps go at the end. */
  function canAdd(type: FlowNodeType) {
    if (type === "public_reply") return triggerFromGraph(graph).type === "comment" && channelCapabilities(channel).publicReply
    if (type === "handoff" || type === "jump") {
      if (!adding || edgeFrom(graph, adding.source, adding.handle)) return false
      return type === "handoff" || graph.nodes.length > 2
    }
    return true
  }
}

const ARIA_AR = {
  "node.a11yDescription.default": "دوس Enter أو المسافة عشان تختار خطوة.",
  "node.a11yDescription.keyboardDisabled": "دوس Enter أو المسافة عشان تختار خطوة، وحرّكها بالأسهم.",
  "edge.a11yDescription.default": "دوس Enter أو المسافة عشان تختار الخط اللي بين خطوتين.",
  "controls.ariaLabel": "أدوات العرض",
  "controls.zoomIn.ariaLabel": "تكبير",
  "controls.zoomOut.ariaLabel": "تصغير",
  "controls.fitView.ariaLabel": "إظهار الكل",
}

function GraphView({ graph, selected, rtl, onSelect, onChange, onReady, children }: { graph: FlowGraph; selected: string | null; rtl: boolean; onSelect: (id: string | null) => void; onChange: (graph: FlowGraph) => void; onReady: (instance: ReactFlowInstance) => void; children: ReactNode }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([])
  // React Flow keeps measured sizes on its own nodes, so the flow is merged into them instead of replacing them.
  useEffect(() => {
    setNodes((now) => graph.nodes.map((node) => ({ ...now.find((item) => item.id === node.id), id: node.id, type: node.type, position: node.position, data: node.data, selected: node.id === selected, initialWidth: STEP_WIDTH, initialHeight: 90 })))
  }, [graph, selected, setNodes])
  const edges: Edge[] = useMemo(
    () => graph.edges.map((edge) => ({ id: edge.id || edgeId(edge.source, edge.sourceHandle || "default", edge.target), source: edge.source, target: edge.target, sourceHandle: edge.sourceHandle || "default", type: "step" })),
    [graph.edges],
  )
  return (
    <div className={s.graph} dir="ltr">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={flowNodeTypes}
        edgeTypes={flowEdgeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_event, node) => onSelect(node.id)}
        onNodeDragStop={(_event, moved) => onChange({ ...graph, nodes: graph.nodes.map((node) => (node.id === moved.id ? { ...node, position: moved.position } : node)) })}
        onConnect={(link: Connection) => onChange(connect(graph, link.source, link.sourceHandle || "default", link.target))}
        onInit={(instance) => onReady(instance as unknown as ReactFlowInstance)}
        deleteKeyCode={null}
        fitView
        fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
        minZoom={0.25}
        ariaLabelConfig={rtl ? ARIA_AR : undefined}
        proOptions={{ hideAttribution: true }}
      >
        <Background gap={22} size={1.6} color="var(--line3)" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
      <div dir={rtl ? "rtl" : "ltr"}>{children}</div>
    </div>
  )
}

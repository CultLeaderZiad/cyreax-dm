import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { matchTypedAnswer } = await import("../lib/flows/answers.ts")
const { arrange, findGaps, insertAfter, removeAnswer, removeStep, waitKindFor } = await import("../lib/flows/edit.ts")
const { movesTo, playFlow } = await import("../lib/flows/preview.ts")
const { applyIncoming } = await import("../lib/flows/engine.ts")

const step = (id: string, type: string, data: Record<string, unknown> = {}) => ({ id, type, position: { x: 0, y: 0 }, data }) as any
const edge = (source: string, target: string, sourceHandle = "default") => ({ id: `${source}-${sourceHandle}-${target}`, source, target, sourceHandle })
const menu = { text: "What would you like?", waitFor: "button", buttons: [{ title: "السعر", payload: "price", keywords: "بكام, how much" }, { title: "Sizes", payload: "sizes" }, { title: "shipping", payload: "ship", typedOnly: true }] }

function shop() {
  return {
    nodes: [step("t", "trigger", { trigger: { type: "comment", keywords: "info", match: "keyword" } }), step("m", "send_message", menu), step("p", "send_message", { text: "850" }), step("s", "send_message", { text: "S to L" }), step("s2", "add_tag", { tags: ["sizes"] })],
    edges: [edge("t", "m"), edge("m", "p", "price"), edge("m", "s", "sizes"), edge("s", "s2")],
  }
}

describe("typed answers", () => {
  it("matches the button text, its extra words and words without a button", () => {
    assert.equal(matchTypedAnswer(menu, "السعر"), "price")
    assert.equal(matchTypedAnswer(menu, "الفستان بكام؟"), "price")
    assert.equal(matchTypedAnswer(menu, "How much is it"), "price")
    assert.equal(matchTypedAnswer(menu, "what about shipping"), "ship")
    assert.equal(matchTypedAnswer(menu, "hello"), null)
  })

  it("keeps typed-only words out of the buttons that are sent", () => {
    const result = applyIncoming({
      graph: shop(), now: Date.now(), random: () => 0, catalog: [], deliveredNodeIds: [], expectedStepToken: "x",
      run: { id: "r", flowId: "f", versionId: "v", contactExternalId: "c", channel: "instagram", status: "active", currentNodeId: "t", waitKind: null, resumeAt: null, expectedPayloads: [], stepToken: "x", steps: 0, context: {} },
      contact: { channel: "instagram", externalId: "c", tags: [], customFields: {}, botPaused: false, optedIn: true, optedOut: false, isFollower: null, lastInboundAt: new Date().toISOString() },
      signal: { kind: "start", eventId: "e", text: "info", inboundJustNow: true },
    } as any)
    const sent = result.effects.find((effect: any) => effect.type === "send") as any
    assert.deepEqual(sent.content.quick_replies.map((reply: any) => reply.payload), ["price", "sizes"])
    assert.deepEqual(result.run.expectedPayloads, ["price", "sizes", "ship"])
  })
})

describe("editing a flow", () => {
  it("puts a step between two others", () => {
    const next = insertAfter(shop(), "t", "default", step("r", "public_reply", { variants: ["Sent"] }))
    assert.deepEqual(next.edges.filter((e) => e.source === "t" || e.source === "r").map((e) => [e.source, e.target]), [["t", "r"], ["r", "m"]])
  })

  it("joins the neighbours when a step is deleted", () => {
    const added = insertAfter(shop(), "t", "default", step("r", "public_reply", { variants: ["Sent"] }))
    const { graph, removed } = removeStep(added, "r")
    assert.deepEqual(removed, ["r"])
    assert.ok(graph.edges.some((e) => e.source === "t" && e.target === "m"))
  })

  it("removes the branches nothing leads to any more, and never the start", () => {
    const { graph, removed } = removeStep(shop(), "m")
    assert.deepEqual(removed.sort(), ["m", "s", "s2"])
    assert.ok(graph.edges.some((e) => e.source === "t" && e.target === "p"))
    assert.deepEqual(removeStep(shop(), "t").removed, [])
  })

  it("removes an answer with its path", () => {
    const { graph, removed } = removeAnswer(shop(), "m", "sizes")
    assert.deepEqual(removed.sort(), ["s", "s2"])
    assert.equal((graph.nodes.find((n) => n.id === "m")?.data.buttons as any[]).length, 2)
  })

  it("does not wait for an answer when the message only has links", () => {
    assert.equal(waitKindFor({ buttons: [{ title: "Open", url: "https://example.org" }] }), "none")
    assert.equal(waitKindFor(menu), "button")
  })

  it("gives every step its own place", () => {
    const spots = arrange(shop()).nodes.map((n) => `${n.position.x}:${n.position.y}`)
    assert.equal(new Set(spots).size, spots.length)
  })

  it("lists what is missing", () => {
    const codes = findGaps(shop()).map((gap) => [gap.code, gap.label])
    assert.deepEqual(codes, [["answer", "shipping"]])
    const empty = { nodes: [step("t", "trigger", { trigger: { type: "keyword_dm", keywords: "" } })], edges: [] }
    assert.deepEqual(findGaps(empty).map((gap) => gap.code), ["keywords", "nothingNext"])
  })
})

describe("preview", () => {
  it("stops at the question, then follows a tap or typed words", () => {
    assert.equal((playFlow(shop(), []).at(-1) as any).waiting, "answer")
    const tapped = playFlow(shop(), [{ tap: "price" }]).filter((line) => line.kind === "step").map((line) => line.nodeId)
    const typed = playFlow(shop(), [{ type: "بكام" }]).filter((line) => line.kind === "step").map((line) => line.nodeId)
    assert.deepEqual(tapped, ["m", "p"])
    assert.deepEqual(typed, tapped)
    assert.equal((playFlow(shop(), [{ type: "???" }]).at(-1) as any).reason, "unmatched")
  })

  it("finds the way to a step", () => {
    assert.deepEqual(movesTo(shop(), "s2"), [{ tap: "sizes" }])
  })
})

describe("ready flows", async () => {
  const { flowTemplates } = await import("../lib/flows/templates.ts")
  const { validateGraph } = await import("../lib/flows/graph.ts")
  for (const language of ["en", "ar"] as const) {
    it(`are valid and only miss the shop's own details (${language})`, () => {
      for (const { id, graph } of flowTemplates(language)) {
        assert.deepEqual(validateGraph(graph), [], id)
        assert.ok(findGaps(graph).every((gap) => gap.code === "blank"), id)
      }
    })
  }
})

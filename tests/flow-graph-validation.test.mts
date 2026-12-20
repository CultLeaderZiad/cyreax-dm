import assert from "node:assert/strict"
import { describe, it } from "node:test"

const { validateGraph } = await import("../lib/flows/graph.ts")

const trigger = { id: "trigger", type: "trigger", position: { x: 0, y: 0 }, data: { trigger: { type: "keyword_dm" } } }

function graphWith(webhookUrl: string) {
  return {
    nodes: [trigger, { id: "hook", type: "webhook", position: { x: 0, y: 100 }, data: { url: webhookUrl, method: "POST" } }],
    edges: [{ id: "e1", source: "trigger", target: "hook" }],
  } as any
}

describe("flow graph validation: webhook step", () => {
  it("rejects a webhook step with no URL instead of publishing a step that never runs", () => {
    const errors = validateGraph(graphWith(""))
    assert.ok(errors.some((message: string) => /no URL/.test(message)), errors.join("; "))
  })

  it("rejects an unsafe URL and accepts a public https one", () => {
    assert.ok(validateGraph(graphWith("http://localhost/hook")).some((message: string) => /https URL/.test(message)))
    assert.deepEqual(validateGraph(graphWith("https://hooks.example.org/in")), [])
  })
})

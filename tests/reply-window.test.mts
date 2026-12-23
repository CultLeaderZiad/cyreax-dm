import assert from "node:assert/strict"
import test from "node:test"
import { awaitsReply, byDeadline, formatLeft, replyWindow } from "../lib/inbox/reply-window.ts"
import { busyHours, percentChange } from "../lib/analytics/busy-hours.ts"

const HOUR = 60 * 60 * 1000
const now = Date.parse("2026-12-23T12:00:00Z")
const waiting = (hoursAgo: number, extra = {}) => ({
  platform: "instagram",
  status: "open",
  last_inbound_at: new Date(now - hoursAgo * HOUR).toISOString(),
  last_message_direction: "in" as const,
  ...extra,
})

test("the reply window moves from open to closing to human only, then ends", () => {
  assert.equal(replyWindow(waiting(1), now)?.state, "open")
  assert.equal(replyWindow(waiting(21), now)?.state, "closing")
  assert.equal(replyWindow(waiting(24), now)?.state, "human_only")
  assert.equal(replyWindow(waiting(24 * 7), now), null)
  assert.equal(replyWindow(waiting(18), now)?.msLeft, 6 * HOUR)
})

test("no deadline when nothing is owed or the channel has none", () => {
  assert.equal(replyWindow(waiting(1, { last_message_direction: "out" }), now), null)
  assert.equal(replyWindow(waiting(1, { status: "resolved" }), now), null)
  assert.equal(replyWindow(waiting(1, { platform: "telegram" }), now), null)
  assert.equal(replyWindow(waiting(1, { platform: "webchat" }), now), null)
  assert.equal(replyWindow(waiting(1, { last_inbound_at: null }), now), null)
})

test("without a direction, the newest message decides who is waiting", () => {
  const at = (h: number) => new Date(now - h * HOUR).toISOString()
  assert.equal(awaitsReply({ last_inbound_at: at(2), last_message_at: at(2) }), true)
  assert.equal(awaitsReply({ last_inbound_at: at(2), last_message_at: at(1) }), false)
})

test("the closest 24-hour deadline comes first and human-only comes last", () => {
  const order = byDeadline([waiting(30, { id: "late" }), waiting(2, { id: "fresh" }), waiting(22, { id: "urgent" })], now)
  assert.deepEqual(order.map((row) => (row.item as { id?: string }).id), ["urgent", "fresh", "late"])
})

test("time left reads in both languages", () => {
  assert.equal(formatLeft(3 * HOUR + 20 * 60_000), "3h 20m")
  assert.equal(formatLeft(45 * 60_000), "45m")
  assert.equal(formatLeft(50 * HOUR), "2d")
  assert.equal(formatLeft(2 * HOUR, true), "2 س")
})

test("busy hours counts by local weekday and hour and ignores bad dates", () => {
  const monday = new Date(2026, 11, 21, 15, 10).toISOString()
  const result = busyHours([monday, monday, new Date(2026, 11, 22, 9).toISOString(), "nope"])
  assert.equal(result.total, 3)
  assert.deepEqual(result.peak, { day: 1, hour: 15, count: 2 })
  assert.equal(busyHours([]).peak, null)
})

test("change is null when there is nothing to compare with", () => {
  assert.equal(percentChange(56, 41), 37)
  assert.equal(percentChange(48, 95), -49)
  assert.equal(percentChange(5, 0), null)
  assert.equal(percentChange(null, 5), null)
})

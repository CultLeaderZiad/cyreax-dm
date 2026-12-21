"use client"

import React, { useState, useEffect } from "react"
import { Bot } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { Pill } from "@/components/ui/Pill"
import { ChannelBadge, type ChannelType } from "@/components/ui/ChannelBadge"
import { EmptyState } from "@/components/ui/EmptyState"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { useTr } from "@/lib/i18n/useTr"

export interface AgentItem {
  id: string
  name: string
  icon: React.ComponentType<{ className?: string }>
  status: "live" | "paused"
  channels: ChannelType[]
  dialects?: string
  scope: string
  isActive: boolean
  metrics: { label: string; value: string }[]
}

export function AiAgentCards({
  onNewAgent,
}: {
  onNewAgent?: () => void
}) {
  const { tr } = useTr()
  const [agents, setAgents] = useState<AgentItem[]>([])
  const [editingAgent, setEditingAgent] = useState<AgentItem | null>(null)
  const [editName, setEditName] = useState("")
  const [editScope, setEditScope] = useState("")

  // The agent and its numbers come from the saved settings and the logged answers, nothing else.
  useEffect(() => {
    let cancelled = false
    Promise.all([
      fetch("/api/ai-agent/settings").then((res) => res.json()).catch(() => null),
      fetch("/api/ai-agent/logs").then((res) => res.json()).catch(() => null),
    ]).then(([settingsData, logsData]) => {
      if (cancelled || !settingsData?.settings) return
      const settings = settingsData.settings
      const isEnabled = Boolean(settings.enabled)
      const logs: Array<{ handoff?: boolean }> = Array.isArray(logsData?.logs) ? logsData.logs : []
      const handedOff = logs.filter((log) => log.handoff).length
      setAgents([
        {
          id: "sales-assistant",
          name: settings.personaName || "AI agent",
          icon: Bot,
          status: isEnabled ? "live" : "paused",
          channels: [],
          scope: settings.persona || "",
          isActive: isEnabled,
          metrics: logs.length
            ? [
                { label: `Answers (latest ${logs.length})`, value: String(logs.length) },
                { label: "Handed to your team", value: String(handedOff) },
              ]
            : [],
        },
      ])
    })
    return () => {
      cancelled = true
    }
  }, [])

  const handleToggle = async (id: string, checked: boolean) => {
    setAgents((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              isActive: checked,
              status: checked ? "live" : "paused",
            }
          : a
      )
    )
    try {
      const res = await fetch("/api/ai-agent/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: checked }),
      })
      if (res.ok) {
        toast.success(checked ? "Agent activated and live" : "Agent paused")
      } else {
        toast.error(tr("Failed to update AI Agent status"))
      }
    } catch {
      toast.error(tr("Network error updating AI Agent"))
    }
  }

  const handleOpenEdit = (agent: AgentItem) => {
    setEditingAgent(agent)
    setEditName(agent.name)
    setEditScope(agent.scope)
  }

  const handleSaveEdit = async () => {
    if (!editingAgent) return
    try {
      const res = await fetch("/api/ai-agent/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          personaName: editName,
          persona: editScope,
          enabled: editingAgent.isActive,
        }),
      })
      if (res.ok) {
        toast.success(tr("Agent settings updated"))
      } else {
        toast.info(tr("Agent settings saved locally"))
      }
    } catch {
      toast.info(tr("Agent settings saved locally"))
    }
    setAgents((prev) =>
      prev.map((a) =>
        a.id === editingAgent.id ? { ...a, name: editName, scope: editScope } : a
      )
    )
    setEditingAgent(null)
  }

  if (agents.length === 0) {
    return (
      <EmptyState
        icon={Bot}
        badge={tr("Agents")}
        title={tr("No AI agent yet")}
        description={tr("Create one to answer DMs from your knowledge.")}
        action={{
          label: tr("New agent"),
          onClick: onNewAgent || (() => toast.info(tr("Creating new AI Agent..."))),
        }}
      />
    )
  }

  return (
    <div className="space-y-3 select-none">
      {agents.map((agent) => {
        const Icon = agent.icon
        return (
          <div
            key={agent.id}
            onClick={() => handleOpenEdit(agent)}
            className="rounded-xl border border-[var(--line)] bg-[var(--s1)] p-4 space-y-3.5 hover:border-[var(--line2)] hover:bg-[var(--s1)]/80 transition-colors cursor-pointer"
          >
            {/* Top row: Icon, Name, Status, Channels, Dialects, Toggle */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--s2)] border border-[var(--line)] flex items-center justify-center text-[var(--gold)] shrink-0 mt-0.5">
                  <Icon className="w-4 h-4" />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[13.5px] font-semibold text-[var(--t1)]">
                      {agent.name}
                    </h3>
                    {agent.status === "live" ? (
                      <Pill variant="green" dot>
                        {tr("Live")}
                      </Pill>
                    ) : (
                      <Pill variant="neutral" dot={false}>
                        {tr("Paused")}
                      </Pill>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap text-[11.5px] text-[var(--t3)]">
                    {/* Channel badges */}
                    <div className="flex items-center gap-1">
                      {agent.channels.map((ch) => (
                        <ChannelBadge key={ch} channel={ch} size="sm" className="w-4 h-4 rounded-full" />
                      ))}
                    </div>

                    {agent.dialects && (
                      <>
                        <span>{agent.dialects}</span>
                        <span>·</span>
                      </>
                    )}

                    <span>{agent.scope}</span>
                  </div>
                </div>
              </div>

              <div
                className="shrink-0 pt-1"
                onClick={(e) => e.stopPropagation()}
              >
                <Switch
                  role="switch"
                  aria-label={agent.isActive ? `Pause ${agent.name}` : `Activate ${agent.name}`}
                  checked={agent.isActive}
                  onCheckedChange={(checked) => handleToggle(agent.id, checked)}
                />
              </div>
            </div>

            {/* Metrics row */}
            {agent.metrics.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-[var(--line)]">
                {agent.metrics.map((m) => (
                  <div key={m.label} className="text-start">
                    <div className="font-mono text-[13px] font-semibold text-[var(--t1)] tabular-nums">
                      {m.value}
                    </div>
                    <div className="text-[10.5px] text-[var(--t3)] font-mono">
                      {m.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )
      })}

      {/* Quick Agent Editor Dialog */}
      <Dialog open={Boolean(editingAgent)} onOpenChange={(open) => !open && setEditingAgent(null)}>
        <DialogContent className="sm:max-w-md bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              Edit {editingAgent?.name}
            </DialogTitle>
            <DialogDescription className="text-xs text-[var(--t3)]">
              {tr("Adjust agent identity and routing handoff rules.")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div>
              <label className="text-[11.5px] text-[var(--t2)] font-medium block mb-1">
                {tr("Agent name")}
              </label>
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-8 bg-[var(--s2)] border border-[var(--line)] rounded-[6px] px-2.5 text-xs text-[var(--t1)] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[11.5px] text-[var(--t2)] font-medium block mb-1">
                {tr("Handoff and scope instructions")}
              </label>
              <textarea
                rows={3}
                value={editScope}
                onChange={(e) => setEditScope(e.target.value)}
                className="w-full bg-[var(--s2)] border border-[var(--line)] rounded-[6px] p-2 text-xs text-[var(--t1)] focus:outline-none resize-none leading-relaxed"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingAgent(null)}
              className="h-[28px] text-xs"
            >
              {tr("Cancel")}
            </Button>
            <Button
              variant="default"
              size="sm"
              onClick={handleSaveEdit}
              className="h-[28px] text-xs"
            >
              {tr("Save changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

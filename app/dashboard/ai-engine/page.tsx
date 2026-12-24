"use client"

import { useState, useEffect, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Plus, Loader2, Play } from "lucide-react"
import { Button } from "@/components/ui/button"
import { AssistantCard } from "@/components/ai-agent/AssistantCard"
import { ReelOrderFunnel } from "@/components/ai-agent/ReelOrderFunnel"
import { KnowledgePanel } from "@/components/ai-agent/KnowledgePanel"
import { ModelKeyPicker } from "@/components/ai-agent/ModelKeyPicker"
import { UnansweredQuestions } from "@/components/ai-agent/UnansweredQuestions"
import { AnalyticsDashboardView } from "@/components/dashboard/AnalyticsDashboardView"
import { ImportLink } from "@/components/ai-agent/ImportLink"
import { AgentTest } from "@/components/ai-agent/AgentTest"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { useTr } from "@/lib/i18n/useTr"

type TabKey = "agents" | "knowledge" | "insights" | "models"

function resolveTab(raw: string | null): TabKey {
  if (raw === "knowledge") return "knowledge"
  if (raw === "insights" || raw === "analytics") return "insights"
  if (raw === "models" || raw === "model-keys" || raw === "model" || raw === "byok") return "models"
  return "agents"
}

function AiAgentContent() {
  const { tr } = useTr()
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawTab = searchParams?.get("tab")
  const [activeTab, setActiveTab] = useState<TabKey>(resolveTab(rawTab))
  const [imported, setImported] = useState(0)
  const [isPlaygroundOpen, setIsPlaygroundOpen] = useState(false)
  // The phone sits beside the settings when there is room, and opens over them when there is not.
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1280px)")
    const update = () => setWide(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])

  // Redirect legacy bookmarks
  useEffect(() => {
    const tab = searchParams?.get("tab")
    if (tab === "coach") {
      router.replace("/dashboard")
    } else if (tab === "content" || tab === "ice-breakers") {
      router.replace("/dashboard/automations")
    } else if (tab === "analytics") {
      handleTabChange("insights")
    } else if (tab === "model-keys" || tab === "model" || tab === "byok") {
      handleTabChange("models")
    } else if (tab && resolveTab(tab) !== activeTab) {
      setActiveTab(resolveTab(tab))
    }
  }, [searchParams])

  function handleTabChange(key: TabKey) {
    setActiveTab(key)
    const params = new URLSearchParams(window.location.search)
    params.set("tab", key)
    router.replace(`/dashboard/ai-engine?${params.toString()}`, { scroll: false })
  }

  return (
    <div className="min-h-[calc(100vh-var(--shell-top,52px))] bg-[var(--bg)] text-[var(--t1)] flex flex-col select-none">
      {/* Main Container */}
      <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
        {/* Header with Title and Actions */}
        <div className="flex items-center justify-between flex-wrap gap-4 pt-1">
          <div className="space-y-1">
            <h1 className="text-[26px] font-medium text-[var(--t1)] tracking-[-0.02em]">
              {tr("AI assistant")}
            </h1>
            <p className="text-[14px] text-[var(--t3)]">{tr("It answers in the customer's dialect, only from the information you give it.")}</p>
          </div>

          <div className="flex items-center gap-2.5">
            <Button variant="secondary" onClick={() => setIsPlaygroundOpen(true)} className="xl:hidden h-11 px-4">
              <Play className="size-4" />
              <span>{tr("Ask it like a customer")}</span>
            </Button>
            <Button onClick={() => handleTabChange("knowledge")} className="h-11 px-4">
              <Plus className="size-4" />
              <span>{tr("Add information")}</span>
            </Button>
          </div>
        </div>

        {/* 4 Tabs Navigation: Agents · Knowledge · Insights · Model & keys */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--line)] pb-px scrollbar-none">
          {[
            { id: "agents" as const, label: tr("Assistant") },
            { id: "knowledge" as const, label: tr("Knowledge") },
            { id: "insights" as const, label: tr("Insights") },
            { id: "models" as const, label: tr("Model & keys") },
          ].map((tab) => {
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={cn(
                  "h-11 shrink-0 whitespace-nowrap px-3.5 text-[14px] font-medium transition-colors cursor-pointer border-b-2 -mb-px flex items-center gap-1.5",
                  isActive
                    ? "border-[var(--gold)] text-[var(--t1)] font-semibold"
                    : "border-transparent text-[var(--t3)] hover:text-[var(--t2)]"
                )}
              >
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
        {/* Tab 1: Agents View */}
        {activeTab === "agents" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <AssistantCard />
            <UnansweredQuestions />
            <KnowledgePanel mode="summary" onAddSource={() => handleTabChange("knowledge")} />
          </div>
        )}

        {/* Tab 2: Knowledge View */}
        {activeTab === "knowledge" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <KnowledgePanel key={imported} mode="full" />
            <ImportLink onAdded={() => setImported((count) => count + 1)} />
            <UnansweredQuestions />
          </div>
        )}

        {/* Tab 3: Insights View */}
        {activeTab === "insights" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <ReelOrderFunnel />
            <AnalyticsDashboardView />
          </div>
        )}

        {/* Tab 4: Model & keys View */}
        {activeTab === "models" && (
          <div className="space-y-6 animate-in fade-in duration-200">
            <ModelKeyPicker mode="full" />
          </div>
        )}
          </div>
          {wide && <aside className="sticky top-6 self-start"><AgentTest framed /></aside>}
        </div>
      </div>

      <Dialog open={isPlaygroundOpen && !wide} onOpenChange={setIsPlaygroundOpen}>
        <DialogContent className="sm:max-w-lg bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
          <DialogHeader><DialogTitle>{tr("Ask it like a customer")}</DialogTitle></DialogHeader>
          <AgentTest framed={false} />
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function AiEnginePage() {
  return (
    <Suspense
      fallback={
        <div className="h-[calc(100vh-var(--shell-top,52px))] flex items-center justify-center bg-[var(--bg)]">
          <Loader2 className="w-7 h-7 text-[var(--t3)] animate-spin" />
        </div>
      }
    >
      <AiAgentContent />
    </Suspense>
  )
}

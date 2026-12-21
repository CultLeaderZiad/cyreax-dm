"use client"

import { use } from "react"
import dynamic from "next/dynamic"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import Link from "next/link"
import { Loader2 } from "lucide-react"
import type { FlowGraph } from "@/lib/flows/types"
import { useTr } from "@/lib/i18n/useTr"

const Canvas = dynamic(() => import("@/components/flows/FlowCanvas"), { ssr: false })

export default function FlowEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { tr } = useTr()
  const { id } = use(params)
  const { data, error, mutate, isLoading } = useSWR(`/api/flows/${id}`, fetcher)
  if (!isLoading && (error || !data?.flow)) {
    return (
      <div role="alert" className="mx-auto max-w-md py-24 text-center space-y-3">
        <p className="text-sm font-semibold">{tr("This flow could not be loaded.")}</p>
        <p className="text-xs text-neutral-500">{String((error as Error | undefined)?.message || "It may have been deleted.")}</p>
        <Link href="/dashboard/flows" className="inline-block text-xs underline">{tr("Back to flows")}</Link>
      </div>
    )
  }
  if (isLoading || !data?.flow) {
    return <div className="flex justify-center py-24"><Loader2 className="w-6 h-6 animate-spin text-white/30" /></div>
  }
  const versions = Array.isArray(data.versions) ? data.versions : []
  const latest = versions[0]
  const graph = (latest?.graph || { nodes: [], edges: [] }) as FlowGraph
  return (
    <Canvas
      flowId={id}
      name={data.flow.name}
      channel={data.flow.channel || "instagram"}
      status={data.flow.status}
      version={latest?.version || 1}
      graph={graph}
      stats={data.stats || []}
      performance={data.performance || { runs: 0, waiting: 0, completed: 0, clicks: 0 }}
      onSaved={() => mutate()}
    />
  )
}

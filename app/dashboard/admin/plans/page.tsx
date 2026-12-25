"use client"

import { fillSlots, useTr } from "@/lib/i18n/useTr"

import { PLAN_CATALOG, type PlanLimits } from "@/lib/billing/plans"
import { TrialGraceSetting } from "@/components/admin/TrialGraceSetting"
import { EntitlementsEditor } from "@/components/admin/EntitlementsEditor"
import { useState, useEffect } from "react"
import { Loader2, Plus, Pencil, Trash2, ExternalLink, RefreshCw } from "lucide-react"
import useSWR from "swr"
import { fetcher } from "@/lib/fetcher"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ConfirmDialog } from "@/components/ui/confirm-dialog"


interface Plan {
  id: string
  name: string
  description: string | null
  price_usd: number
  price_yearly: number | null
  price_egp?: number | null
  price_yearly_egp?: number | null
  catalog_plan_id?: string | null
  whop_variant_id?: string | null
  whop_variant_id_yearly?: string | null
  entitlements?: PlanLimits | null
  billing_cycle: "monthly" | "yearly" | "lifetime"
  features: string[] | null
  is_active: boolean
  stripe_price_id: string | null
  is_contact_sales: boolean
  platforms: {
    instagram: boolean
    facebook: boolean
    telegram: boolean
  }
}

interface Agent {
  id: string
  name: string
}

interface PlanAgent {
  plan_id: string
  agent_id: string
}

const EMPTY_FORM = {
  name: "",
  description: "",
  price_usd: "",
  price_yearly: "",
  price_egp: "",
  price_yearly_egp: "",
  catalog_plan_id: "",
  whop_variant_id: "",
  whop_variant_id_yearly: "",
  entitlements: null as PlanLimits | null,
  billing_cycle: "monthly" as Plan["billing_cycle"],
  features: "",
  stripe_price_id: "",
  is_active: true,
  is_contact_sales: false,
  platforms: {
    instagram: true,
    facebook: true,
    telegram: false,
  }
}

export default function DashboardAdminPlansPage() {
  const { tr } = useTr()
  const cycleLabels = { monthly: tr("monthly"), yearly: tr("yearly"), lifetime: tr("lifetime") }
  const [plans, setPlans] = useState<Plan[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [planAgents, setPlanAgents] = useState<PlanAgent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ ...EMPTY_FORM })

  const { data: whopStatus, mutate: mutateWhopStatus } = useSWR<{ configured: boolean; plans: Record<string, { whop: { title: string | null; price: number | null; currency: string | null } | null; error: string | null }> }>(
    "/api/admin/plans/whop-status",
    fetcher,
    { revalidateOnFocus: true },
  )
  useEffect(() => {
    fetchPlans()
  }, [])

  async function fetchPlans() {
    try {
      setError("")
      const [plansRes, agentsRes, planAgentsRes] = await Promise.all([
        fetch("/api/admin/plans"),
        fetch("/api/admin/agents"),
        fetch("/api/admin/plan-agents")
      ])

      if (!plansRes.ok) throw new Error(tr("Failed to load plans"))
      
      const plansData = await plansRes.json()
      setPlans(plansData)

      if (agentsRes.ok) {
        setAgents(await agentsRes.json())
      }
      
      if (planAgentsRes.ok) {
        setPlanAgents(await planAgentsRes.json())
      }
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleTogglePlanAgent = async (planId: string, agentId: string, enable: boolean) => {
    try {
      // Optimistic
      if (enable) {
        setPlanAgents([...planAgents, { plan_id: planId, agent_id: agentId }])
      } else {
        setPlanAgents(planAgents.filter(pa => !(pa.plan_id === planId && pa.agent_id === agentId)))
      }

      const res = await fetch("/api/admin/plan-agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan_id: planId, agent_id: agentId, enable })
      })

      if (!res.ok) throw new Error(tr("Failed to update agent mapping"))
    } catch (err) {
      fetchPlans() // revert
      toast.error(tr("Failed to update mapping"))
    }
  }

  const openCreate = () => {
    setEditingId(null)
    setForm({ ...EMPTY_FORM })
    setDialogOpen(true)
  }

  const openEdit = (plan: Plan) => {
    setEditingId(plan.id)
    setForm({
      name: plan.name,
      description: plan.description || "",
      price_usd: String(plan.price_usd),
      price_yearly: plan.price_yearly !== null ? String(plan.price_yearly) : "",
      price_egp: plan.price_egp != null ? String(plan.price_egp) : "",
      price_yearly_egp: plan.price_yearly_egp != null ? String(plan.price_yearly_egp) : "",
      catalog_plan_id: plan.catalog_plan_id || "",
      whop_variant_id: plan.whop_variant_id || "",
      whop_variant_id_yearly: plan.whop_variant_id_yearly || "",
      entitlements: plan.entitlements || null,
      billing_cycle: plan.billing_cycle,
      features: Array.isArray(plan.features) ? plan.features.join(", ") : "",
      stripe_price_id: plan.stripe_price_id || "",
      is_active: plan.is_active,
      is_contact_sales: plan.is_contact_sales,
      platforms: plan.platforms || {
        instagram: true,
        facebook: true,
            telegram: false,
          }
    })
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.price_usd) {
      toast.error(tr("Name and price are required"))
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        price_usd: parseFloat(form.price_usd),
        price_yearly: form.price_yearly ? parseFloat(form.price_yearly) : null,
        price_egp: form.price_egp ? Math.round(parseFloat(form.price_egp)) : null,
        price_yearly_egp: form.price_yearly_egp ? Math.round(parseFloat(form.price_yearly_egp)) : null,
        catalog_plan_id: form.catalog_plan_id || null,
        whop_variant_id: form.whop_variant_id.trim() || null,
        whop_variant_id_yearly: form.whop_variant_id_yearly.trim() || null,
        entitlements: form.entitlements,
        billing_cycle: form.billing_cycle,
        features: form.features
          .split(",")
          .map((f) => f.trim())
          .filter(Boolean),
        stripe_price_id: form.stripe_price_id.trim() || null,
        is_active: form.is_active,
        is_contact_sales: form.is_contact_sales,
        platforms: form.platforms,
      }

      const res = editingId
        ? await fetch(`/api/admin/plans/${editingId}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })
        : await fetch("/api/admin/plans", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || tr("Failed to save plan"))
      }

      setDialogOpen(false)
      await fetchPlans()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  const [syncing, setSyncing] = useState(false)
  async function syncFromWhop() {
    setSyncing(true)
    try {
      const res = await fetch("/api/admin/plans/whop-sync", { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { toast.error(data.error || tr("Could not reach the card checkout")); return }
      toast.success(data.updated?.length ? fillSlots(tr("Prices updated from card checkout: {count}"), { count: data.updated.length }) : tr("Prices already match card checkout"))
      await fetchPlans()
      await mutateWhopStatus()
    } finally {
      setSyncing(false)
    }
  }

  const handleToggleActive = async (plan: Plan) => {
    try {
      const res = await fetch(`/api/admin/plans/${plan.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !plan.is_active }),
      })
      if (!res.ok) throw new Error(tr("Failed to update plan"))
      await fetchPlans()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const [planToDelete, setPlanToDelete] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const handleDelete = (id: string) => {
    setPlanToDelete(id)
  }

  const handleConfirmDelete = async () => {
    if (!planToDelete) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/admin/plans/${planToDelete}`, { method: "DELETE" })
      if (!res.ok) throw new Error(tr("Failed to delete plan"))
      toast.success(tr("Plan deleted"))
      setPlanToDelete(null)
      await fetchPlans()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-medium leading-tight tracking-[-0.02em] text-[var(--t1)]">{tr("Plans & Billing")}</h1>
          <p className="text-xs text-[var(--t3)] mt-1">
            {tr("Changes go live on the public pricing page immediately.")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={syncFromWhop} disabled={syncing} variant="secondary" className="font-semibold">
            {syncing ? <Loader2 className="w-4 h-4 me-1.5 animate-spin" /> : <RefreshCw className="w-4 h-4 me-1.5" />} {tr("Sync prices from card checkout")}
          </Button>
          <Button onClick={openCreate} className="bg-[var(--gold)] text-black hover:bg-[var(--gold2)] font-semibold">
            <Plus className="w-4 h-4 me-1.5" /> {tr("Add Plan")}
          </Button>
        </div>
      </div>

      <TrialGraceSetting />

      {error && (
        <div className="p-4 bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/20 rounded-lg text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center p-12">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--t3)]" />
        </div>
      ) : plans.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-[#0a0a0a] p-12 text-center max-w-xl mx-auto my-8">
          <div className="w-16 h-16 mx-auto mb-4 bg-[var(--s2)] rounded-2xl flex items-center justify-center border border-[var(--line)]">
            <Plus className="w-7 h-7 text-[var(--t2)]" />
          </div>
          <h3 className="text-base font-bold text-[var(--t1)] mb-1">{tr("No Custom Plans Created")}</h3>
          <p className="text-sm text-[var(--t2)] mb-6">
            {tr("Create your first subscription tier or enterprise plan to display on the public pricing page.")}
          </p>
          <Button onClick={openCreate} className="bg-[var(--gold)] hover:bg-[var(--gold2)] text-black font-semibold text-xs cursor-pointer">
            <Plus className="w-4 h-4 me-1.5" /> {tr("Add Plan")}
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 items-stretch">
          {plans.map((plan) => (
            <div key={plan.id} className="relative flex flex-col h-full">
              <div
                className={`border border-[var(--line)] hover:border-[var(--line2)] bg-[var(--s1)] rounded-2xl p-6 flex flex-col justify-between gap-4 h-full shadow-xl backdrop-blur-md transition-all ${
                  !plan.is_active ? "border-dashed shadow-none" : ""
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-[var(--t1)] text-lg">{plan.name}</h3>
                    <p className="text-xs text-[var(--t2)] mt-1 line-clamp-2">
                      {plan.description || tr("No description")}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(plan)}
                      className="p-2 hover:bg-[var(--s3)] rounded-lg transition-colors text-[var(--t2)] hover:text-white cursor-pointer"
                      title={tr("Edit plan")}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(plan.id)}
                      className="p-2 hover:bg-red-500/10 rounded-lg transition-colors text-[var(--t2)] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                      title={tr("Delete plan")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <WhopLine id={plan.whop_variant_id} status={plan.whop_variant_id ? whopStatus?.plans?.[plan.whop_variant_id] : undefined} localPrice={plan.price_usd} />

                <div className="mt-auto pt-4 border-t border-[var(--line)] flex items-center justify-between">
                  <div className="flex items-baseline gap-1">
                    <span className="tabular-nums text-2xl text-[var(--t1)] font-bold">${plan.price_usd}</span>
                    <span className="text-[12px] text-[var(--t3)]">
                      /{cycleLabels[plan.billing_cycle] || plan.billing_cycle}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[12px] font-bold ${
                        plan.is_active ? "text-green-700 dark:text-green-400" : "text-[var(--t3)]"
                      }`}
                    >
                      {plan.is_active ? tr("Live") : tr("Hidden")}
                    </span>
                    <Switch
                      checked={plan.is_active}
                      onCheckedChange={() => handleToggleActive(plan)}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
          {plans.length === 0 && (
            <div className="col-span-full p-8 text-center border border-dashed border-[var(--line)] rounded-xl text-[var(--t3)]">
              {tr("No plans found. Create one to get started.")}
            </div>
          )}
        </div>
      )}

      {/* Plan-to-Agent Matrix */}
      {!loading && plans.length > 0 && agents.length > 0 && (
        <div className="mt-12">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-[var(--t1)]">{tr("Plan-Agent Matrix")}</h2>
            <p className="text-xs text-[var(--t3)] mt-1">
              {tr("Configure which AI agents are available in each plan. Changes apply immediately.")}
            </p>
          </div>
          <div className="bg-[var(--s1)] border border-[var(--line)] rounded-2xl overflow-x-auto">
            <table className="w-full text-start text-sm whitespace-nowrap">
              <thead className="bg-[var(--s2)] border-b border-[var(--line)]">
                <tr>
                  <th className="px-6 py-4 text-[12px] st text-[var(--t3)] sticky start-0 bg-[var(--s1)] z-10 border-e border-[var(--line)]">{tr("Agent")}</th>
                  {plans.map(plan => (
                    <th key={plan.id} className="px-6 py-4 text-[12px] st text-[var(--t3)] text-center">
                      {plan.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {agents.map(agent => (
                  <tr key={agent.id} className="hover:bg-[var(--s3)] transition-colors">
                    <td className="px-6 py-4 font-bold text-[var(--t1)] sticky start-0 bg-[var(--s1)] z-10 border-e border-[var(--line)]">
                      {agent.name}
                    </td>
                    {plans.map(plan => {
                      const isEnabled = planAgents.some(pa => pa.plan_id === plan.id && pa.agent_id === agent.id)
                      return (
                        <td key={plan.id} className="px-6 py-4 text-center">
                          <Switch
                            checked={isEnabled}
                            onCheckedChange={(v) => handleTogglePlanAgent(plan.id, agent.id, v)}
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="bg-[var(--s1)] border-[var(--line)] text-[var(--t1)] max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? tr("Edit Plan") : tr("Add Plan")}</DialogTitle>
            <DialogDescription className="text-[var(--t2)]">
              {editingId
                ? tr("Update the plan — changes apply to the public pricing page immediately.")
                : tr("Create a new plan visible on the public pricing page.")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-[var(--t2)]">{tr("Name")}</Label>
                <Input
                  className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]"
                  placeholder={tr("Pro Plan")}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("Price (Mo)")}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]"
                    placeholder="9.99"
                    value={form.price_usd}
                    disabled={Boolean(form.whop_variant_id.trim())}
                    title={form.whop_variant_id.trim() ? tr("Follows the card checkout price") : undefined}
                    onChange={(e) => setForm({ ...form, price_usd: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("Price (Yr)")}</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]"
                    placeholder="99.99"
                    value={form.price_yearly}
                    disabled={Boolean(form.whop_variant_id_yearly.trim())}
                    title={form.whop_variant_id_yearly.trim() ? tr("Follows the card checkout price") : undefined}
                    onChange={(e) => setForm({ ...form, price_yearly: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("EGP price (Mo / one-time)")}</Label>
                  <Input type="number" step="1" min="0" className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]" placeholder="1450"
                    value={form.price_egp} onChange={(e) => setForm({ ...form, price_egp: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("EGP price (Yr)")}</Label>
                  <Input type="number" step="1" min="0" className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]" placeholder="14500"
                    value={form.price_yearly_egp} onChange={(e) => setForm({ ...form, price_yearly_egp: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-[var(--t2)]">{tr("Grants plan (limits) on approval")}</Label>
                <select className="w-full h-9 rounded-md bg-[var(--s2)] border border-[var(--line)] text-[var(--t1)] px-2 text-sm"
                  value={form.catalog_plan_id} onChange={(e) => setForm({ ...form, catalog_plan_id: e.target.value })}>
                  <option value="">{tr("Default (monthly → Creator, other → Creator Plus)")}</option>
                  {PLAN_CATALOG.filter((entry) => !entry.hidden).map((entry) => (
                    <option key={entry.id} value={entry.id}>{entry.name}</option>
                  ))}
                </select>
                <p className="text-[12px] text-[var(--t3)]">{tr("Egyptian customers can pay the EGP price by e-wallet or InstaPay.")}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("Card checkout plan ID (Mo / one-time)")}</Label>
                  <Input dir="ltr" className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)] tabular-nums" placeholder="plan_XXXXXXXX"
                    value={form.whop_variant_id} onChange={(e) => setForm({ ...form, whop_variant_id: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[var(--t2)]">{tr("Card checkout plan ID (Yr)")}</Label>
                  <Input dir="ltr" className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)] tabular-nums" placeholder="plan_XXXXXXXX"
                    value={form.whop_variant_id_yearly} onChange={(e) => setForm({ ...form, whop_variant_id_yearly: e.target.value })} />
                </div>
              </div>
              <p className="text-[12px] text-[var(--t3)]">{tr("The plan ID of the pricing option in your card checkout dashboard. Card checkout is offered only when this is set.")}</p>
              <EntitlementsEditor
                catalogPlanId={form.catalog_plan_id}
                value={form.entitlements}
                onChange={(next) => setForm({ ...form, entitlements: next })}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-[var(--t2)]">{tr("Description")}</Label>
              <Textarea
                className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]"
                placeholder={tr("What does this plan include?")}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-[var(--t2)]">{tr("Billing Cycle")}</Label>
                <Select
                  value={form.billing_cycle}
                  onValueChange={(v) =>
                    setForm({ ...form, billing_cycle: v as Plan["billing_cycle"] })
                  }
                >
                  <SelectTrigger className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[var(--s1)] border-[var(--line)] text-[var(--t1)]">
                    <SelectItem value="monthly">{tr("Monthly")}</SelectItem>
                    <SelectItem value="yearly">{tr("Yearly")}</SelectItem>
                    <SelectItem value="lifetime">{tr("Lifetime")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-[var(--t2)]">{tr("Features (comma separated)")}</Label>
              <Textarea
                className="bg-[var(--s2)] border-[var(--line)] text-[var(--t1)]"
                placeholder={tr("Unlimited automations, AI ice breakers, Priority support")}
                value={form.features}
                onChange={(e) => setForm({ ...form, features: e.target.value })}
              />
            </div>

            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between rounded-lg border border-[var(--line)] px-4 py-3">
                <div>
                  <p className="text-sm text-[var(--t1)]">{tr("Active on pricing page")}</p>
                  <p className="text-xs text-[var(--t3)]">{tr("Toggle to show or hide this plan publicly.")}</p>
                </div>
                <Switch
                  checked={form.is_active}
                  onCheckedChange={(v) => setForm({ ...form, is_active: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--line)] px-4 py-3">
                <div>
                  <p className="text-sm text-[var(--t1)]">{tr("Contact Sales / Enterprise Plan")}</p>
                  <p className="text-xs text-[var(--t3)]">{tr("Enable this if it's a custom/enterprise plan without fixed pricing.")}</p>
                </div>
                <Switch
                  checked={form.is_contact_sales}
                  onCheckedChange={(v) => setForm({ ...form, is_contact_sales: v })}
                />
              </div>
            </div>

            <div className="space-y-3 pt-2">
              <Label className="text-[var(--t2)]">{tr("Supported Platforms")}</Label>
              <div className="grid grid-cols-2 gap-3">
                {Object.keys(form.platforms).map((platform) => (
                  <div key={platform} className="flex items-center justify-between rounded-lg border border-[var(--line)] px-3 py-2 bg-[var(--s2)]">
                    <span className="text-sm text-[var(--t1)] capitalize">{platform}</span>
                    <Switch
                      checked={form.platforms[platform as keyof typeof form.platforms]}
                      onCheckedChange={(v) => setForm({
                        ...form,
                        platforms: { ...form.platforms, [platform]: v }
                      })}
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} className="border-[var(--line)] text-[var(--t2)] hover:bg-white/5">
              {tr("Cancel")}
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-[var(--gold)] text-black hover:bg-[var(--gold2)] font-semibold disabled:opacity-50"
            >
              {saving ? tr("Saving...") : editingId ? tr("Save Changes") : tr("Create Plan")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!planToDelete}
        onOpenChange={(open) => !open && setPlanToDelete(null)}
        title={tr("Delete plan")}
        description={tr("Are you sure you want to delete this subscription plan? Users currently subscribed will not be affected until their billing period ends.")}
        confirmLabel={tr("Delete plan")}
        variant="destructive"
        loading={deleting}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}

function WhopLine({ id, status, localPrice }: { id?: string | null; status?: { whop: { title: string | null; price: number | null; currency: string | null } | null; error: string | null }; localPrice: number }) {
  const { tr, trf } = useTr()
  if (!id) {
    return <p className="text-[12px] text-amber-700 dark:text-amber-400">{tr("No card checkout plan id: card checkout is off for this plan. Edit the plan to add one.")}</p>
  }
  const live = status?.whop
  const mismatch = live?.price != null && live.currency === "USD" && Math.abs(live.price - Number(localPrice)) > 0.001
  return (
    <div className="rounded-lg border border-[var(--line)] bg-[var(--s2)] p-3 space-y-1">
      <div className="flex items-center justify-between gap-2">
        <code className="font-mono text-[12px] text-[var(--t2)] truncate" dir="ltr">{id}</code>
        <a href={`https://whop.com/checkout/${id}`} target="_blank" rel="noopener noreferrer" className="shrink-0 text-[var(--t2)] hover:text-white transition-colors" title={tr("Open this plan's checkout page")}>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
      {!status ? (
        <p className="text-[12px] text-[var(--t3)] animate-pulse">{tr("Checking card checkout...")}</p>
      ) : status.error ? (
        <p className="text-[12px] text-red-700 dark:text-red-400">{status.error}</p>
      ) : (
        <p className="text-[12px] text-[var(--t2)]" >
          {trf("Live price: {price}", { price: <bdi>{live?.title || tr("plan")}{live?.price != null ? ` · ${live.price} ${live.currency || ""}` : ""}</bdi> })}
          {mismatch && <span className="text-amber-700 dark:text-amber-400"> · {trf("differs from the price shown here ({price})", { price: `$${localPrice}` })}</span>}
        </p>
      )}
    </div>
  )
}

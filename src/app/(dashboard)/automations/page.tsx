"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Zap,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  ToggleLeft,
  ToggleRight,
  CakeSlice,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { triggerMeta, formatRelative } from "@/lib/automations/trigger-meta"
import type { AutomationTriggerType } from "@/types"

// Pre-built cake shop automation template — passed as query param to /automations/new
const CAKE_SHOP_PRESET = encodeURIComponent(
  JSON.stringify({
    name: "Cake Shop Bot",
    description: "Full WhatsApp ordering flow — menu, order collection, bill generation.",
    trigger_type: "new_message_received",
    trigger_config: {},
    is_active: false,
    steps: [
      {
        step_type: "cake_shop_bot",
        step_config: {
          shop_name: "",
          shop_address: "",
          shop_phone: "",
        },
      },
    ],
  }),
)

interface AutomationRow {
  id: string
  name: string
  description: string | null
  trigger_type: AutomationTriggerType
  is_active: boolean
  last_triggered_at: string | null
  created_at: string
}

export default function AutomationsPage() {
  const router = useRouter()
  const [automations, setAutomations] = useState<AutomationRow[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch("/api/automations")
        if (!res.ok) throw new Error(`Failed: ${res.status}`)
        const json = (await res.json()) as { automations: AutomationRow[] }
        if (!cancelled) setAutomations(json.automations ?? [])
      } catch (err) {
        if (!cancelled) {
          console.error(err)
          toast.error("Couldn't load automations.")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function handleToggle(row: AutomationRow) {
    const next = !row.is_active
    setAutomations((prev) =>
      prev.map((a) => (a.id === row.id ? { ...a, is_active: next } : a)),
    )
    try {
      const res = await fetch(`/api/automations/${row.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ is_active: next }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        const firstIssue = body?.issues?.[0]
        throw new Error(firstIssue?.message ?? body?.error ?? "Update failed")
      }
    } catch (err) {
      // Revert on failure
      setAutomations((prev) =>
        prev.map((a) => (a.id === row.id ? { ...a, is_active: row.is_active } : a)),
      )
      toast.error(err instanceof Error ? err.message : "Couldn't update automation.")
    }
  }

  async function handleDelete(row: AutomationRow) {
    if (!window.confirm(`Delete "${row.name}"?`)) return
    setAutomations((prev) => prev.filter((a) => a.id !== row.id))
    try {
      const res = await fetch(`/api/automations/${row.id}`, { method: "DELETE" })
      if (!res.ok) throw new Error(`Delete failed: ${res.status}`)
      toast.success("Automation deleted.")
    } catch (err) {
      console.error(err)
      toast.error("Couldn't delete automation.")
      // Reload to restore state
      const res = await fetch("/api/automations")
      if (res.ok) {
        const json = (await res.json()) as { automations: AutomationRow[] }
        setAutomations(json.automations ?? [])
      }
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-white">Automations</h1>
          <p className="mt-1 text-sm text-slate-400">
            Trigger actions automatically based on contact activity or schedules.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => router.push(`/automations/new?preset=${CAKE_SHOP_PRESET}`)}
            className="border-emerald-700 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200"
          >
            <CakeSlice className="h-4 w-4" />
            Cake Shop Bot
          </Button>
          <Button onClick={() => router.push("/automations/new")}>
            <Plus className="h-4 w-4" />
            New automation
          </Button>
        </div>
      </header>

      {automations.length === 0 ? (
        <EmptyState onCreate={() => router.push("/automations/new")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {automations.map((a) => (
            <AutomationCard
              key={a.id}
              automation={a}
              onEdit={() => router.push(`/automations/${a.id}/edit`)}
              onDelete={() => handleDelete(a)}
              onToggle={() => handleToggle(a)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-700 bg-slate-900/50 px-6 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800">
        <Zap className="h-6 w-6 text-slate-500" />
      </div>
      <h2 className="mt-4 text-base font-medium text-white">No automations yet</h2>
      <p className="mt-1 max-w-md text-sm text-slate-400">
        Automatically send messages, tag contacts, assign conversations, and more
        — triggered by incoming messages, keywords, or a schedule.
      </p>
      <Button onClick={onCreate} className="mt-5">
        <Plus className="h-4 w-4" />
        Create your first automation
      </Button>
    </div>
  )
}

function AutomationCard({
  automation,
  onEdit,
  onDelete,
  onToggle,
}: {
  automation: AutomationRow
  onEdit: () => void
  onDelete: () => void
  onToggle: () => void
}) {
  const meta = triggerMeta(automation.trigger_type)
  const ToggleIcon = automation.is_active ? ToggleRight : ToggleLeft

  return (
    <div className="flex flex-col rounded-lg border border-slate-800 bg-slate-900 p-4 transition-colors hover:border-slate-700">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Zap className="h-4 w-4 shrink-0 text-primary" />
          <h3 className="truncate text-sm font-semibold text-white">{automation.name}</h3>
        </div>
        <Badge
          variant="outline"
          className={cn(
            "shrink-0 text-[10px]",
            automation.is_active
              ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-300"
              : "border-slate-700 bg-slate-800 text-slate-400",
          )}
        >
          {automation.is_active ? "Active" : "Inactive"}
        </Badge>
      </div>

      {automation.description && (
        <p className="mt-2 line-clamp-2 text-xs text-slate-400">{automation.description}</p>
      )}

      <div className="mt-3 flex items-center gap-2">
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
            meta.pillClass,
          )}
        >
          {meta.label}
        </span>
      </div>

      <div className="mt-3 text-[11px] text-slate-500">
        Last triggered: {formatRelative(automation.last_triggered_at)}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-800 pt-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={automation.is_active ? "Deactivate" : "Activate"}
          className={cn(
            "flex items-center gap-1.5 text-xs transition-colors",
            automation.is_active
              ? "text-emerald-400 hover:text-emerald-300"
              : "text-slate-500 hover:text-slate-300",
          )}
        >
          <ToggleIcon className="h-4 w-4" />
          {automation.is_active ? "Active" : "Inactive"}
        </button>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDelete}
            className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>
    </div>
  )
}

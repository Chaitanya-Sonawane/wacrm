"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"

import {
  AutomationBuilder,
  fromServerSteps,
} from "@/components/automations/automation-builder"
import type { BuilderInitial, ServerStepNode } from "@/components/automations/automation-builder"
import type { AutomationTriggerType } from "@/types"

interface AutomationRow {
  id: string
  name: string
  description: string | null
  trigger_type: AutomationTriggerType
  trigger_config: Record<string, unknown>
  is_active: boolean
}

export default function EditAutomationPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()

  const [initial, setInitial] = useState<BuilderInitial | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    if (!params.id) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/automations/${params.id}`)
        if (res.status === 404) {
          if (!cancelled) setNotFound(true)
          return
        }
        if (!res.ok) throw new Error(`Failed: ${res.status}`)
        const json = (await res.json()) as {
          automation: AutomationRow
          steps: ServerStepNode[]
        }
        if (!cancelled) {
          const { automation, steps } = json
          setInitial({
            id: automation.id,
            name: automation.name,
            description: automation.description ?? "",
            trigger_type: automation.trigger_type,
            trigger_config: automation.trigger_config ?? {},
            is_active: automation.is_active,
            steps: fromServerSteps(steps ?? []),
          })
        }
      } catch (err) {
        if (!cancelled) {
          console.error(err)
          toast.error("Couldn't load automation.")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [params.id])

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
      </div>
    )
  }

  if (notFound || !initial) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-sm text-slate-400">Automation not found.</p>
        <button
          type="button"
          onClick={() => router.push("/automations")}
          className="text-sm text-primary hover:opacity-80"
        >
          ← Back to automations
        </button>
      </div>
    )
  }

  return <AutomationBuilder initial={initial} />
}

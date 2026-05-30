"use client"

import { use } from "react"
import { AutomationBuilder } from "@/components/automations/automation-builder"
import type { BuilderInitial, BuilderStep } from "@/components/automations/automation-builder"
import type { AutomationTriggerType, AutomationStepType } from "@/types"

function cid() {
  return (
    "c_" +
    (typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Date.now().toString(36))
  )
}

const BLANK: BuilderInitial = {
  name: "",
  description: "",
  trigger_type: "new_message_received",
  trigger_config: {},
  is_active: false,
  steps: [],
}

function parsePreset(raw: string | undefined): BuilderInitial {
  if (!raw) return BLANK
  try {
    const p = JSON.parse(decodeURIComponent(raw))
    const steps: BuilderStep[] = (p.steps ?? []).map(
      (s: { step_type: AutomationStepType; step_config: Record<string, unknown> }) => ({
        cid: cid(),
        step_type: s.step_type,
        step_config: s.step_config ?? {},
      }),
    )
    return {
      name:           p.name           ?? "",
      description:    p.description    ?? "",
      trigger_type:   (p.trigger_type  ?? "new_message_received") as AutomationTriggerType,
      trigger_config: p.trigger_config ?? {},
      is_active:      p.is_active      ?? false,
      steps,
    }
  } catch {
    return BLANK
  }
}

export default function NewAutomationPage({
  searchParams,
}: {
  searchParams: Promise<{ preset?: string }>
}) {
  const { preset } = use(searchParams)
  const initial = parsePreset(preset)
  return <AutomationBuilder initial={initial} />
}

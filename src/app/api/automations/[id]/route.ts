import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { replaceSteps } from '@/lib/automations/steps-tree'
import { validateTriggerForActivation, validateStepsForActivation } from '@/lib/automations/validate'

async function requireUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, status: 401, body: { error: 'Unauthorized' } }
  return { ok: true as const, userId: user.id, supabase }
}

type Params = Promise<{ id: string }>

export async function GET(_req: Request, { params }: { params: Params }) {
  const guard = await requireUser()
  if (!guard.ok) return NextResponse.json(guard.body, { status: guard.status })

  const { id } = await params
  const { data, error } = await guard.supabase
    .from('automations')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Load steps
  const { data: steps } = await guard.supabase
    .from('automation_steps')
    .select('*')
    .eq('automation_id', id)
    .order('position', { ascending: true })

  return NextResponse.json({ automation: data, steps: steps ?? [] })
}

export async function PATCH(req: Request, { params }: { params: Params }) {
  const guard = await requireUser()
  if (!guard.ok) return NextResponse.json(guard.body, { status: guard.status })

  const { id } = await params
  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })

  const { name, description, trigger_type, trigger_config, is_active, steps } = body

  // Validate before activating
  if (is_active) {
    const triggerIssues = validateTriggerForActivation(trigger_type, trigger_config ?? {})
    const stepIssues = validateStepsForActivation(flattenApiSteps(steps ?? []))
    const issues = [...triggerIssues, ...stepIssues]
    if (issues.length) {
      return NextResponse.json(
        { error: 'Validation failed', issues: issues.map((m) => ({ message: m })) },
        { status: 422 },
      )
    }
  }

  const admin = supabaseAdmin()

  const updatePayload: Record<string, unknown> = {}
  if (name !== undefined) updatePayload.name = name.trim()
  if (description !== undefined) updatePayload.description = description ?? null
  if (trigger_type !== undefined) updatePayload.trigger_type = trigger_type
  if (trigger_config !== undefined) updatePayload.trigger_config = trigger_config
  if (is_active !== undefined) updatePayload.is_active = is_active

  const { data: automation, error } = await admin
    .from('automations')
    .update(updatePayload)
    .eq('id', id)
    .select()
    .single()

  if (error || !automation) {
    return NextResponse.json({ error: error?.message ?? 'Update failed' }, { status: 500 })
  }

  if (steps !== undefined) {
    const err = await replaceSteps(id, toBuilderSteps(steps))
    if (err) return NextResponse.json({ error: err }, { status: 500 })
  }

  return NextResponse.json({ automation })
}

export async function DELETE(_req: Request, { params }: { params: Params }) {
  const guard = await requireUser()
  if (!guard.ok) return NextResponse.json(guard.body, { status: guard.status })

  const { id } = await params
  const { error } = await supabaseAdmin().from('automations').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// ---- helpers (mirrors route.ts) ----

function flattenApiSteps(
  steps: ApiStep[],
): { step_type: string; step_config: Record<string, unknown> }[] {
  const out: { step_type: string; step_config: Record<string, unknown> }[] = []
  for (const s of steps) {
    out.push({ step_type: s.step_type, step_config: s.step_config ?? {} })
    if (s.branches?.yes) out.push(...flattenApiSteps(s.branches.yes))
    if (s.branches?.no) out.push(...flattenApiSteps(s.branches.no))
  }
  return out
}

interface ApiStep {
  step_type: string
  step_config: Record<string, unknown>
  branches?: { yes?: ApiStep[]; no?: ApiStep[] }
}

function toBuilderSteps(
  steps: ApiStep[],
  parentId?: string,
  branch?: 'yes' | 'no',
): import('@/lib/automations/steps-tree').BuilderStepInput[] {
  return steps.map((s, i) => ({
    step_type: s.step_type,
    step_config: s.step_config ?? {},
    position: i,
    parent_step_id: parentId ?? null,
    branch: branch ?? null,
    children: s.branches
      ? [
          ...toBuilderSteps(s.branches.yes ?? [], undefined, 'yes'),
          ...toBuilderSteps(s.branches.no ?? [], undefined, 'no'),
        ]
      : [],
  }))
}

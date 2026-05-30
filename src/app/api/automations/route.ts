import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { supabaseAdmin } from '@/lib/automations/admin-client'
import { replaceSteps } from '@/lib/automations/steps-tree'
import { validateTriggerForActivation, validateStepsForActivation } from '@/lib/automations/validate'

async function requireUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, status: 401, body: { error: 'Unauthorized' } }
  return { ok: true as const, userId: user.id, supabase }
}

export async function GET() {
  const guard = await requireUser()
  if (!guard.ok) return NextResponse.json(guard.body, { status: guard.status })

  const { data, error } = await guard.supabase
    .from('automations')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ automations: data ?? [] })
}

export async function POST(request: Request) {
  const guard = await requireUser()
  if (!guard.ok) return NextResponse.json(guard.body, { status: guard.status })
  const { userId } = guard

  const body = await request.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })

  const { name, description, trigger_type, trigger_config, is_active, steps } = body

  if (!name?.trim()) return NextResponse.json({ error: 'name is required' }, { status: 400 })
  if (!trigger_type) return NextResponse.json({ error: 'trigger_type is required' }, { status: 400 })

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
  const { data: automation, error: insertErr } = await admin
    .from('automations')
    .insert({
      user_id: userId,
      name: name.trim(),
      description: description ?? null,
      trigger_type,
      trigger_config: trigger_config ?? {},
      is_active: is_active ?? false,
    })
    .select()
    .single()

  if (insertErr || !automation) {
    return NextResponse.json({ error: insertErr?.message ?? 'insert failed' }, { status: 500 })
  }

  if (steps?.length) {
    const err = await replaceSteps(automation.id, toBuilderSteps(steps))
    if (err) return NextResponse.json({ error: err }, { status: 500 })
  }

  return NextResponse.json({ automation }, { status: 201 })
}

// Flatten nested API steps (with branches) into a flat list for validation
function flattenApiSteps(steps: ApiStep[]): { step_type: string; step_config: Record<string, unknown> }[] {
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

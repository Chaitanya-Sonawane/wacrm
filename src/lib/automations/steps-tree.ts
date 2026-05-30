import { supabaseAdmin } from './admin-client'

export interface BuilderStepInput {
  id?: string
  step_type: string
  step_config: Record<string, unknown>
  position: number
  parent_step_id?: string | null
  branch?: 'yes' | 'no' | null
  children?: BuilderStepInput[]
}

export async function insertSteps(
  automationId: string,
  steps: BuilderStepInput[],
): Promise<string | null> {
  const rows = flattenSteps(automationId, steps, null)
  if (rows.length === 0) return null
  const { error } = await supabaseAdmin().from('automation_steps').insert(rows)
  return error ? error.message : null
}

export async function replaceSteps(
  automationId: string,
  steps: BuilderStepInput[],
): Promise<string | null> {
  const db = supabaseAdmin()
  const { error: delErr } = await db
    .from('automation_steps')
    .delete()
    .eq('automation_id', automationId)
  if (delErr) return delErr.message
  return insertSteps(automationId, steps)
}

export async function loadStepsTree(automationId: string): Promise<BuilderStepInput[]> {
  const { data, error } = await supabaseAdmin()
    .from('automation_steps')
    .select('*')
    .eq('automation_id', automationId)
    .order('position', { ascending: true })
  if (error || !data) return []
  return data as BuilderStepInput[]
}

function flattenSteps(
  automationId: string,
  steps: BuilderStepInput[],
  parentId: string | null,
): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = []
  for (const step of steps) {
    const id = step.id ?? crypto.randomUUID()
    rows.push({
      id,
      automation_id: automationId,
      parent_step_id: parentId,
      branch: step.branch ?? null,
      step_type: step.step_type,
      step_config: step.step_config,
      position: step.position,
    })
    if (step.children?.length) {
      rows.push(...flattenSteps(automationId, step.children, id))
    }
  }
  return rows
}

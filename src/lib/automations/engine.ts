import type {
  Automation,
  AutomationLogStepResult,
  AutomationStep,
  AutomationTriggerType,
  ConditionStepConfig,
  KeywordMatchTriggerConfig,
  SendMessageStepConfig,
  SendTemplateStepConfig,
  SendWebhookStepConfig,
  TagStepConfig,
  UpdateContactFieldStepConfig,
  WaitStepConfig,
  CreateDealStepConfig,
  AssignConversationStepConfig,
} from '@/types'
import { supabaseAdmin } from './admin-client'
import { sendTextViaWhatsApp, sendTemplateViaWhatsApp } from './meta-send'
import { runCakeShopBot } from './cake-shop-bot'
import type { CakeShopBotConfig } from './cake-shop-bot'

export interface AutomationContext {
  message_text?: string
  conversation_id?: string
  vars?: Record<string, unknown>
  tag_id?: string
  agent_id?: string
  /** Populated for inbound media messages (image, document, etc.) */
  media_url?: string
  content_type?: string
}

export interface DispatchInput {
  userId: string
  triggerType: AutomationTriggerType
  contactId?: string | null
  context?: AutomationContext
}

export async function runAutomationsForTrigger(input: DispatchInput): Promise<void> {
  try {
    const db = supabaseAdmin()
    const { data: automations, error } = await db
      .from('automations')
      .select('*')
      .eq('user_id', input.userId)
      .eq('trigger_type', input.triggerType)
      .eq('is_active', true)

    if (error) { console.error('[automations] fetch failed:', error); return }
    if (!automations?.length) return

    for (const automation of automations as Automation[]) {
      if (!triggerMatches(automation, input.context)) continue
      try {
        await executeAutomation(automation, input)
      } catch (err) {
        console.error('[automations] execute failed:', automation.id, err)
      }
    }
  } catch (err) {
    console.error('[automations] dispatch failed:', err)
  }
}

export async function resumePendingExecution(pending: {
  id: string
  automation_id: string
  user_id: string
  contact_id: string | null
  log_id: string | null
  parent_step_id: string | null
  branch: 'yes' | 'no' | null
  next_step_position: number
  context: AutomationContext
}): Promise<void> {
  const db = supabaseAdmin()
  const { data: automation, error } = await db
    .from('automations')
    .select('*')
    .eq('id', pending.automation_id)
    .single()

  if (error || !automation) {
    console.error('[automations] resume: missing automation', pending.automation_id)
    await markPending(pending.id, 'failed')
    return
  }

  try {
    await executeStepsFrom({
      automation: automation as Automation,
      contactId: pending.contact_id,
      context: pending.context ?? {},
      parentStepId: pending.parent_step_id,
      branch: pending.branch,
      startPosition: pending.next_step_position,
      logId: pending.log_id,
      triggerEvent: 'resumed_wait',
    })
    await markPending(pending.id, 'done')
  } catch (err) {
    console.error('[automations] resume failed:', err)
    await markPending(pending.id, 'failed')
  }
}

async function executeAutomation(automation: Automation, input: DispatchInput) {
  const db = supabaseAdmin()
  const { data: log, error: logErr } = await db
    .from('automation_logs')
    .insert({
      automation_id: automation.id,
      user_id: automation.user_id,
      contact_id: input.contactId ?? null,
      trigger_event: input.triggerType,
      steps_executed: [],
      status: 'success',
    })
    .select()
    .single()

  if (logErr || !log) { console.error('[automations] cannot create log:', logErr); return }

  await executeStepsFrom({
    automation,
    contactId: input.contactId ?? null,
    context: input.context ?? {},
    parentStepId: null,
    branch: null,
    startPosition: 0,
    logId: log.id,
    triggerEvent: input.triggerType,
  })

  const { error: rpcErr } = await db.rpc('increment_automation_execution_count', {
    p_automation_id: automation.id,
  } as never)
  if (rpcErr) console.error('[automations] increment counter failed:', rpcErr)
}

interface ExecuteArgs {
  automation: Automation
  contactId: string | null
  context: AutomationContext
  parentStepId: string | null
  branch: 'yes' | 'no' | null
  startPosition: number
  logId: string | null
  triggerEvent: string
}

async function executeStepsFrom(args: ExecuteArgs): Promise<void> {
  const db = supabaseAdmin()

  const baseQuery = db
    .from('automation_steps')
    .select('*')
    .eq('automation_id', args.automation.id)
    .gte('position', args.startPosition)
    .order('position', { ascending: true })

  const scoped =
    args.parentStepId === null
      ? baseQuery.is('parent_step_id', null)
      : baseQuery.eq('parent_step_id', args.parentStepId).eq('branch', args.branch ?? 'yes')

  const { data: steps, error: stepsErr } = await scoped
  if (stepsErr) { await finalizeLog(args.logId, 'failed', stepsErr.message); return }
  if (!steps?.length) {
    if (args.parentStepId === null && args.logId) await finalizeLog(args.logId, 'success', null)
    return
  }

  const results: AutomationLogStepResult[] = []
  let overallStatus: 'success' | 'partial' | 'failed' = 'success'
  let firstError: string | null = null

  for (const step of steps as AutomationStep[]) {
    const result = await executeStep(step, args)
    results.push(result)

    if (result.status === 'failed') {
      if (overallStatus === 'success') overallStatus = 'partial'
      if (!firstError) firstError = result.detail ?? 'step failed'
    }

    if (step.step_type === 'wait' && result.status === 'success') {
      overallStatus = 'partial'
      break
    }
  }

  if (args.logId) {
    await db
      .from('automation_logs')
      .update({ steps_executed: results, status: overallStatus, error_message: firstError })
      .eq('id', args.logId)
  }
}

async function executeStep(step: AutomationStep, args: ExecuteArgs): Promise<AutomationLogStepResult> {
  const db = supabaseAdmin()
  try {
    switch (step.step_type) {

      case 'wait': {
        const cfg = step.step_config as WaitStepConfig
        const ms = waitMs(cfg)
        await db.from('automation_pending_executions').insert({
          automation_id: args.automation.id,
          user_id: args.automation.user_id,
          contact_id: args.contactId,
          log_id: args.logId,
          parent_step_id: args.parentStepId,
          branch: args.branch,
          next_step_position: step.position + 1,
          context: args.context,
          run_at: new Date(Date.now() + ms).toISOString(),
          status: 'pending',
        } as never)
        return { step_id: step.id, step_type: step.step_type, status: 'success', detail: `waiting ${cfg.amount} ${cfg.unit}` }
      }

      case 'send_message': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as SendMessageStepConfig
        await sendTextViaWhatsApp({
          userId: args.automation.user_id,
          contactId: args.contactId,
          conversationId: args.context.conversation_id ?? null,
          text: interpolate(cfg.text, args.context),
        })
        return ok(step)
      }

      case 'send_template': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as SendTemplateStepConfig
        await sendTemplateViaWhatsApp({
          userId: args.automation.user_id,
          contactId: args.contactId,
          conversationId: args.context.conversation_id ?? null,
          templateName: cfg.template_name,
          language: cfg.language,
          variables: cfg.variables,
        })
        return ok(step)
      }

      case 'add_tag': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as TagStepConfig
        await db.from('contact_tags').upsert(
          { contact_id: args.contactId, tag_id: cfg.tag_id },
          { onConflict: 'contact_id,tag_id', ignoreDuplicates: true },
        )
        return ok(step)
      }

      case 'remove_tag': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as TagStepConfig
        await db.from('contact_tags').delete().eq('contact_id', args.contactId).eq('tag_id', cfg.tag_id)
        return ok(step)
      }

      case 'assign_conversation': {
        if (!args.context.conversation_id) return skip(step, 'no conversation')
        const cfg = step.step_config as AssignConversationStepConfig
        if (cfg.mode === 'specific' && cfg.agent_id) {
          await db
            .from('conversations')
            .update({ assigned_agent_id: cfg.agent_id, updated_at: new Date().toISOString() })
            .eq('id', args.context.conversation_id)
        }
        return ok(step)
      }

      case 'update_contact_field': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as UpdateContactFieldStepConfig
        const builtIn = ['name', 'email', 'company', 'phone']
        if (builtIn.includes(cfg.field)) {
          await db
            .from('contacts')
            .update({ [cfg.field]: cfg.value, updated_at: new Date().toISOString() })
            .eq('id', args.contactId)
        } else {
          const { data: field } = await db
            .from('custom_fields')
            .select('id')
            .eq('user_id', args.automation.user_id)
            .eq('field_name', cfg.field)
            .maybeSingle()
          if (field) {
            await db.from('contact_custom_values').upsert(
              { contact_id: args.contactId, custom_field_id: field.id, value: cfg.value },
              { onConflict: 'contact_id,custom_field_id' },
            )
          }
        }
        return ok(step)
      }

      case 'create_deal': {
        if (!args.contactId) return skip(step, 'no contact')
        const cfg = step.step_config as CreateDealStepConfig
        await db.from('deals').insert({
          user_id: args.automation.user_id,
          contact_id: args.contactId,
          conversation_id: args.context.conversation_id ?? null,
          pipeline_id: cfg.pipeline_id,
          stage_id: cfg.stage_id,
          title: interpolate(cfg.title, args.context),
          value: cfg.value ?? 0,
        })
        return ok(step)
      }

      case 'close_conversation': {
        if (!args.context.conversation_id) return skip(step, 'no conversation')
        await db
          .from('conversations')
          .update({ status: 'closed', updated_at: new Date().toISOString() })
          .eq('id', args.context.conversation_id)
        return ok(step)
      }

      case 'send_webhook': {
        const cfg = step.step_config as SendWebhookStepConfig
        if (!cfg.url) return fail(step, 'missing url')
        const body = cfg.body_template
          ? interpolate(cfg.body_template, args.context)
          : JSON.stringify({ contact_id: args.contactId, context: args.context })
        const res = await fetch(cfg.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(cfg.headers as Record<string, string> ?? {}) },
          body,
        })
        if (!res.ok) return fail(step, `webhook returned ${res.status}`)
        return ok(step)
      }

      case 'condition': {
        const cfg = step.step_config as ConditionStepConfig
        const passed = await evaluateCondition(cfg, args)
        const branch = passed ? 'yes' : 'no'
        await executeStepsFrom({ ...args, parentStepId: step.id, branch, startPosition: 0 })
        return ok(step)
      }

      case 'cake_shop_bot': {
        if (!args.contactId) return skip(step, 'no contact')
        if (!args.context.message_text && !args.context.media_url) return skip(step, 'no message content')
        const cfg = step.step_config as CakeShopBotConfig
        await runCakeShopBot({
          userId: args.automation.user_id,
          contactId: args.contactId,
          conversationId: args.context.conversation_id ?? '',
          messageText: args.context.message_text ?? '',
          mediaUrl: args.context.media_url ?? null,
          contentType: args.context.content_type ?? 'text',
          config: cfg,
        })
        return ok(step)
      }

      default:
        return skip(step, 'unknown step type')
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[automations] step failed:', step.step_type, msg)
    return fail(step, msg)
  }
}

// ── Trigger matching ─────────────────────────────────────────────

function triggerMatches(automation: Automation, context?: AutomationContext): boolean {
  if (automation.trigger_type !== 'keyword_match') return true
  const cfg = automation.trigger_config as KeywordMatchTriggerConfig
  if (!cfg?.keywords?.length) return false
  const text = context?.message_text ?? ''
  const haystack = cfg.case_sensitive ? text : text.toLowerCase()
  return cfg.keywords.some((kw) => {
    const needle = cfg.case_sensitive ? kw : kw.toLowerCase()
    return cfg.match_type === 'exact' ? haystack === needle : haystack.includes(needle)
  })
}

// ── Condition evaluation ─────────────────────────────────────────

async function evaluateCondition(cfg: ConditionStepConfig, args: ExecuteArgs): Promise<boolean> {
  const db = supabaseAdmin()
  switch (cfg.subject) {
    case 'tag_presence': {
      if (!args.contactId || !cfg.operand) return false
      const { data } = await db
        .from('contact_tags')
        .select('id')
        .eq('contact_id', args.contactId)
        .eq('tag_id', cfg.operand)
        .maybeSingle()
      return !!data
    }
    case 'contact_field': {
      if (!args.contactId || !cfg.operand) return false
      const { data } = await db.from('contacts').select(cfg.operand).eq('id', args.contactId).maybeSingle()
      return data ? String((data as Record<string, unknown>)[cfg.operand] ?? '') === (cfg.value ?? '') : false
    }
    case 'message_content': {
      const text = (args.context.message_text ?? '').toLowerCase()
      return text.includes((cfg.operand ?? '').toLowerCase())
    }
    case 'time_of_day': {
      if (!cfg.operand) return false
      const [start, end] = cfg.operand.split('-')
      const now = new Date()
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      return hhmm >= start && hhmm <= end
    }
    default:
      return false
  }
}

// ── Utilities ────────────────────────────────────────────────────

function waitMs(cfg: WaitStepConfig): number {
  const unit = cfg.unit === 'minutes' ? 60_000 : cfg.unit === 'hours' ? 3_600_000 : 86_400_000
  return cfg.amount * unit
}

function interpolate(template: string, ctx: AutomationContext): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (key === 'message') return ctx.message_text ?? ''
    return String((ctx.vars ?? {})[key] ?? '')
  })
}

async function finalizeLog(logId: string | null, status: string, error: string | null) {
  if (!logId) return
  await supabaseAdmin()
    .from('automation_logs')
    .update({ status, error_message: error })
    .eq('id', logId)
}

async function markPending(id: string, status: string) {
  await supabaseAdmin()
    .from('automation_pending_executions')
    .update({ status })
    .eq('id', id)
}

function ok(step: AutomationStep): AutomationLogStepResult {
  return { step_id: step.id, step_type: step.step_type, status: 'success' }
}

function skip(step: AutomationStep, detail: string): AutomationLogStepResult {
  return { step_id: step.id, step_type: step.step_type, status: 'skipped', detail }
}

function fail(step: AutomationStep, detail: string): AutomationLogStepResult {
  return { step_id: step.id, step_type: step.step_type, status: 'failed', detail }
}

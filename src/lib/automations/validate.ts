export function validateTriggerForActivation(
  triggerType: string,
  triggerConfig: Record<string, unknown>,
): string[] {
  const issues: string[] = []
  if (triggerType === 'keyword_match') {
    const kw = triggerConfig?.keywords
    if (!Array.isArray(kw) || kw.length === 0) {
      issues.push('keyword_match trigger requires at least one keyword')
    }
  }
  if (triggerType === 'tag_added') {
    if (!triggerConfig?.tag_id) {
      issues.push('tag_added trigger requires a tag_id')
    }
  }
  return issues
}

export function validateStepsForActivation(
  steps: { step_type: string; step_config: Record<string, unknown> }[],
): string[] {
  const issues: string[] = []
  for (const step of steps) {
    if (step.step_type === 'send_message' && !step.step_config?.text?.toString().trim()) {
      issues.push('send_message step requires non-empty text')
    }
    if (step.step_type === 'send_template' && !step.step_config?.template_name) {
      issues.push('send_template step requires a template_name')
    }
    if (step.step_type === 'send_webhook' && !step.step_config?.url) {
      issues.push('send_webhook step requires a url')
    }
    if (step.step_type === 'wait') {
      const amount = Number(step.step_config?.amount)
      if (!amount || amount <= 0) issues.push('wait step requires a positive amount')
    }
  }
  return issues
}

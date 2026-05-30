import type { AutomationTriggerType } from '@/types'

interface TriggerMeta {
  label: string
  pillClass: string
}

const TRIGGER_META: Record<AutomationTriggerType, TriggerMeta> = {
  new_message_received: { label: 'New message', pillClass: 'border-blue-700/50 bg-blue-500/10 text-blue-400' },
  first_inbound_message: { label: 'First message', pillClass: 'border-green-700/50 bg-green-500/10 text-green-400' },
  keyword_match: { label: 'Keyword', pillClass: 'border-purple-700/50 bg-purple-500/10 text-purple-400' },
  new_contact_created: { label: 'New contact', pillClass: 'border-cyan-700/50 bg-cyan-500/10 text-cyan-400' },
  conversation_assigned: { label: 'Assigned', pillClass: 'border-yellow-700/50 bg-yellow-500/10 text-yellow-400' },
  tag_added: { label: 'Tag added', pillClass: 'border-pink-700/50 bg-pink-500/10 text-pink-400' },
  time_based: { label: 'Scheduled', pillClass: 'border-orange-700/50 bg-orange-500/10 text-orange-400' },
}

export function triggerMeta(type: AutomationTriggerType): TriggerMeta {
  return TRIGGER_META[type] ?? { label: type, pillClass: 'border-slate-700 bg-slate-800 text-slate-400' }
}

export function formatRelative(date: string | null | undefined): string {
  if (!date) return 'never'
  const diff = Date.now() - new Date(date).getTime()
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  const months = Math.floor(days / 30)
  if (months < 12) return `${months}mo ago`
  return `${Math.floor(months / 12)}y ago`
}

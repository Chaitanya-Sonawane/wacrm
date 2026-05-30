import { supabaseAdmin } from './admin-client'
import { decrypt } from '@/lib/whatsapp/encryption'

// ── Config helpers ────────────────────────────────────────────

async function getWhatsAppConfig(userId: string) {
  const { data } = await supabaseAdmin()
    .from('whatsapp_config')
    .select('phone_number_id, access_token')
    .eq('user_id', userId)
    .eq('status', 'connected')
    .maybeSingle()
  if (!data) return null
  return {
    phone_number_id: data.phone_number_id,
    access_token: decrypt(data.access_token),
  }
}

async function getContactPhone(contactId: string): Promise<string | null> {
  const { data } = await supabaseAdmin()
    .from('contacts')
    .select('phone')
    .eq('id', contactId)
    .maybeSingle()
  return data?.phone ?? null
}

// ── DB persistence ────────────────────────────────────────────

/**
 * Persist an outbound bot message to the messages table so the inbox
 * shows a complete two-way conversation thread.
 */
async function saveOutboundMessage(args: {
  conversationId: string | null
  contentType: 'text' | 'image' | 'document' | 'audio' | 'video' | 'template' | 'interactive'
  contentText: string | null
  mediaUrl?: string | null
  templateName?: string | null
  messageId: string | null   // WhatsApp message id returned by Meta
}): Promise<void> {
  if (!args.conversationId) return
  await supabaseAdmin().from('messages').insert({
    conversation_id:  args.conversationId,
    sender_type:      'bot',
    content_type:     args.contentType,
    content_text:     args.contentText,
    media_url:        args.mediaUrl    ?? null,
    template_name:    args.templateName ?? null,
    message_id:       args.messageId   ?? null,
    status:           'sent',
    created_at:       new Date().toISOString(),
  })
}

// ── Public send functions ─────────────────────────────────────

interface SendTextArgs {
  userId: string
  contactId: string
  conversationId: string | null
  text: string
}

export async function sendTextViaWhatsApp(args: SendTextArgs): Promise<void> {
  const [config, phone] = await Promise.all([
    getWhatsAppConfig(args.userId),
    getContactPhone(args.contactId),
  ])
  if (!config || !phone) throw new Error('Missing WhatsApp config or contact phone')

  const res = await fetch(
    `https://graph.facebook.com/v19.0/${config.phone_number_id}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.access_token}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'text',
        text: { body: args.text },
      }),
    },
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(`Meta API error: ${JSON.stringify(err)}`)
  }
  const json = await res.json().catch(() => ({}))
  const messageId: string | null = json?.messages?.[0]?.id ?? null

  await saveOutboundMessage({
    conversationId: args.conversationId,
    contentType:    'text',
    contentText:    args.text,
    messageId,
  })
}

interface SendButtonsArgs {
  userId: string
  contactId: string
  conversationId: string | null
  body: string
  buttons: { id: string; title: string }[]
}

export async function sendButtonsViaWhatsApp(args: SendButtonsArgs): Promise<void> {
  const [config, phone] = await Promise.all([
    getWhatsAppConfig(args.userId),
    getContactPhone(args.contactId),
  ])
  if (!config || !phone) throw new Error('Missing WhatsApp config or contact phone')

  const res = await fetch(
    `https://graph.facebook.com/v19.0/${config.phone_number_id}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.access_token}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: args.body },
          action: {
            buttons: args.buttons.slice(0, 3).map((b) => ({
              type: 'reply',
              reply: { id: b.id, title: b.title.slice(0, 20) },
            })),
          },
        },
      }),
    },
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(`Meta API error: ${JSON.stringify(err)}`)
  }
  const json = await res.json().catch(() => ({}))
  const messageId: string | null = json?.messages?.[0]?.id ?? null

  // Store as interactive so the bubble renders with the right affordance.
  // Content text is the body so agents can read what was asked.
  await saveOutboundMessage({
    conversationId: args.conversationId,
    contentType:    'interactive',
    contentText:    args.body,
    messageId,
  })
}

interface SendTemplateArgs {
  userId: string
  contactId: string
  conversationId: string | null
  templateName: string
  language?: string
  variables?: Record<string, string>
}

export async function sendTemplateViaWhatsApp(args: SendTemplateArgs): Promise<void> {
  const [config, phone] = await Promise.all([
    getWhatsAppConfig(args.userId),
    getContactPhone(args.contactId),
  ])
  if (!config || !phone) throw new Error('Missing WhatsApp config or contact phone')

  const components = args.variables
    ? [{ type: 'body', parameters: Object.values(args.variables).map((v) => ({ type: 'text', text: v })) }]
    : []

  const res = await fetch(
    `https://graph.facebook.com/v19.0/${config.phone_number_id}/messages`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.access_token}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: phone,
        type: 'template',
        template: {
          name: args.templateName,
          language: { code: args.language ?? 'en_US' },
          components,
        },
      }),
    },
  )
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(`Meta API error: ${JSON.stringify(err)}`)
  }
  const json = await res.json().catch(() => ({}))
  const messageId: string | null = json?.messages?.[0]?.id ?? null

  await saveOutboundMessage({
    conversationId: args.conversationId,
    contentType:    'template',
    contentText:    null,
    templateName:   args.templateName,
    messageId,
  })
}

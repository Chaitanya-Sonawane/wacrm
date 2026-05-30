// src/lib/cake-shop/menu-whatsapp.ts
// Sends the full menu as multiple WhatsApp messages.
// Uses the wacrm meta-send helpers (userId/contactId aware).

import { sendTextViaWhatsApp, sendButtonsViaWhatsApp } from '@/lib/automations/meta-send'
import { MENU_SECTIONS, priceStr } from './menu-data'

const BADGE_ICON: Record<string, string> = {
  bestseller: '⭐',
  hot:        '🔥',
  trending:   '📈',
  new:        '✨',
  popular:    '💚',
  eggless:    '🥚',
  healthy:    '🌿',
  seasonal:   '🌸',
}

const CAT_EMOJI: Record<string, string> = {
  cream:    '🎂',
  designer: '🎨',
  eggless:  '🥚',
  mousse:   '🧁',
  pastry:   '🥐',
  cookies:  '🍪',
  muffin:   '🧁',
}

interface SendArgs {
  userId: string
  contactId: string
  conversationId: string
}

export async function sendFullMenu(args: SendArgs): Promise<void> {
  const send = (text: string) =>
    sendTextViaWhatsApp({ ...args, text })

  for (const sec of MENU_SECTIONS) {
    const emoji = CAT_EMOJI[sec.id] ?? '🎂'
    const lines = sec.items
      .map((item, i) => {
        const icons = item.badges
          .filter((b) => BADGE_ICON[b])
          .map((b) => BADGE_ICON[b])
          .join('')
        return `${i + 1}. *${item.name}* ${icons}\n   _${item.desc}_\n   💰 ${priceStr(item)}`
      })
      .join('\n\n')

    await send(`${emoji} *${sec.label.toUpperCase()}*\n${'─'.repeat(24)}\n\n${lines}`)
    // small gap so messages arrive in order
    await new Promise((r) => setTimeout(r, 350))
  }

  await send(
    `━━━━━━━━━━━━━━━━━━━━━━\n📌 *GOOD TO KNOW*\n━━━━━━━━━━━━━━━━━━━━━━\n` +
    `📍 Delivery across city — ₹100 flat\n` +
    `⏰ Min. 24 hrs advance booking\n` +
    `🥚 Eggless available on *ALL* cakes\n` +
    `📸 Photo cakes — just send your photo!\n` +
    `💳 UPI / GPay / PhonePe accepted\n\n` +
    `*Type any cake name to start ordering instantly!*\nOr tap a button below 👇`,
  )

  await sendButtonsViaWhatsApp({
    ...args,
    body: 'Ready to order? 🎂',
    buttons: [
      { id: 'btn_order',  title: '📋 Place Order' },
      { id: 'btn_custom', title: '🎨 Custom Cake'  },
      { id: 'btn_help',   title: '💬 Talk to Us'   },
    ],
  })
}

// lib/menu-whatsapp.ts
// Sends the full Amit Bakery menu as multiple attractive WhatsApp messages.
// Called ONLY from flow-engine — never sends the welcome message itself.

import { sendText, sendButtons } from "@/lib/sender"
import { MENU_SECTIONS } from "@/lib/menu-data"

// Badge icons shown inline beside cake names
const BADGE_ICON: Record<string, string> = {
  bestseller: "⭐",
  hot:        "🔥",
  trending:   "📈",
  new:        "✨",
  popular:    "💚",
  eggless:    "🥚",
  healthy:    "🌿",
  seasonal:   "🌸",
}

function badgeIcons(badges: string[]): string {
  return badges
    .filter(b => BADGE_ICON[b])
    .map(b => BADGE_ICON[b])
    .join("")
}

function priceStr(item: any): string {
  if (item.from)       return `from ₹${item.from.toLocaleString("en-IN")}`
  if (item.unitPrice)  return `₹${item.unitPrice} ${item.unit ?? ""}`
  return `₹${item.p500?.toLocaleString("en-IN")} / ₹${item.p1k?.toLocaleString("en-IN")}`
}

// Category header emojis (fallback if not in menu-data)
const CAT_EMOJI: Record<string, string> = {
  cream:     "🎂",
  designer:  "🎨",
  eggless:   "🥚",
  mousse:    "🧁",
  pastry:    "🥐",
  bread:     "🍞",
  cookies:   "🍪",
  muffin:    "🧁",
  drinks:    "🥤",
}

// ── Main export ───────────────────────────────────────────────
export async function sendFullMenu(to: string): Promise<void> {

  // Send each category as its own bubble
  for (const sec of MENU_SECTIONS) {
    const emoji = CAT_EMOJI[sec.id] ?? "🎂"

    const lines = sec.items.map((item, i) => {
      const icons = badgeIcons(item.badges)
      const price = priceStr(item)
      return `${i + 1}. *${item.name}* ${icons}\n   _${item.desc}_\n   💰 ${price}`
    }).join("\n\n")

    const msg =
`${emoji} *${sec.label.toUpperCase()}*
${"─".repeat(24)}

${lines}`

    await sendText(to, msg)
    // 350ms gap so messages arrive in order on slow connections
    await new Promise(r => setTimeout(r, 350))
  }

  // Footer info block
  await sendText(to,
`━━━━━━━━━━━━━━━━━━━━━━
📌 *GOOD TO KNOW*
━━━━━━━━━━━━━━━━━━━━━━
📍 Delivery across Pune — ₹100 flat
⏰ Min. 24 hrs advance booking
🥚 Eggless available on *ALL* cakes
📸 Photo cakes — just send your photo!
💳 UPI / GPay / PhonePe accepted
🎨 Custom designs — just describe & we quote!

*Type any cake name to start ordering instantly!*
Or tap a button below 👇`)

  // Action buttons
  await sendButtons(to,
    "Ready to order? 🎂",
    [
      { id: "btn_order",  title: "📋 Place Order" },
      { id: "btn_custom", title: "🎨 Custom Cake"  },
      { id: "btn_help",   title: "💬 Talk to Us"   },
    ]
  )
}

// lib/bot/menu-whatsapp.ts
// Sends the full categorised menu as WhatsApp messages.

import { sendText, sendButtons } from "./sender"
import { MENU_SECTIONS } from "@/lib/automations/menu-data"

export async function sendFullMenu(to: string): Promise<void> {
  await sendText(to, MENU_INTRO)

  for (const sec of MENU_SECTIONS) {
    const lines = sec.items.map((item, i) => {
      const priceStr = item.from
        ? `from ₹${item.from.toLocaleString()}`
        : item.unitPrice
          ? `₹${item.unitPrice} ${item.unit ?? ""}`
          : `₹${item.p500} / ₹${item.p1k}`

      const badges = item.badges
        .filter(b => ["bestseller", "hot", "trending", "new", "popular"].includes(b))
        .map(b =>
          b === "bestseller" ? "⭐" :
          b === "hot" || b === "trending" ? "🔥" :
          b === "new" ? "✨" : ""
        )
        .join("")

      return `${i + 1}. *${item.name}* ${badges}\n   ${item.desc}\n   💰 ${priceStr}`
    }).join("\n\n")

    await sendText(to, `🎂 *${sec.label.toUpperCase()}*\n${"─".repeat(22)}\n\n${lines}`)
    await new Promise(r => setTimeout(r, 300))
  }

  await sendText(to, MENU_FOOTER)

  await sendButtons(to, "Ready to order? 🎂", "Choose an option", [
    { id: "btn_order",  title: "📋 Place Order" },
    { id: "btn_custom", title: "🎨 Custom Design" },
    { id: "btn_help",   title: "💬 Talk to Us" },
  ])
}

const MENU_INTRO = `🎉 *Oh, you're in for a treat!*

Here's our complete freshly baked menu — 9 categories, 70+ items!

Tap any cake name to order instantly, or reply *ORDER* to start booking. 👇`

const MENU_FOOTER = `━━━━━━━━━━━━━━━━━━━━
📌 *GOOD TO KNOW*
━━━━━━━━━━━━━━━━━━━━
📍 Delivery across Pune — ₹100 flat
⏰ Min 24 hrs advance booking
🥚 Eggless available on ALL cakes
📸 Photo cakes — just send your photo!
💳 Online payment accepted

Type the *cake name* to order it instantly!
Reply *ORDER* to begin booking 📋
Reply *CUSTOM* for a fully custom cake 🎨`

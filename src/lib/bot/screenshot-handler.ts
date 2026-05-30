// src/lib/bot/screenshot-handler.ts
// Called from the webhook when a customer sends an IMAGE message
// after their order is in "bill_sent" status.
// Staff sees the screenshot in CRM and manually adds tag payment_received.

import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function sendText(to: string, text: string) {
  const BASE_URL = "https://graph.facebook.com/v19.0"
  const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID!
  const TOKEN    = process.env.WHATSAPP_ACCESS_TOKEN!
  const res = await fetch(`${BASE_URL}/${PHONE_ID}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "text",
      text: { body: text, preview_url: false },
    }),
  })
  if (!res.ok) throw new Error(`WA send error ${res.status}`)
  return res.json()
}

export async function handlePaymentScreenshot(phone: string, mediaId: string) {
  // Check if this customer has an order awaiting payment
  const { data: order } = await supabase
    .from("orders")
    .select("order_id, customer_name, status, advance")
    .eq("phone", phone)
    .in("status", ["bill_sent", "advance_pending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .single()

  if (!order) {
    // Not a payment screenshot context — let staff see it in CRM
    return
  }

  // Save screenshot media ID so staff can verify
  await supabase
    .from("orders")
    .update({
      payment_screenshot_media_id: mediaId,
      status: "screenshot_received",
      updated_at: new Date().toISOString(),
    })
    .eq("order_id", order.order_id)

  // Acknowledge customer immediately
  await sendText(phone,
`Thank you, ${order.customer_name}! We've received your payment screenshot. 🙏

*Order #${order.order_id}*

Our team is verifying the payment and will confirm your booking within *15 minutes*.

We'll send you a confirmation message as soon as it's done! 🎂`)

  // Notify shop owner
  const ownerPhone = process.env.OWNER_PHONE?.replace(/\D/g, "")
  if (ownerPhone) {
    await sendText(ownerPhone,
`🔔 *Payment screenshot received!*

Order: #${order.order_id}
Customer: ${order.customer_name} (${phone})
Amount expected: Rs. ${order.advance}

Please verify the screenshot in CRM and add tag *payment_received* to confirm the slot.`)
  }
}

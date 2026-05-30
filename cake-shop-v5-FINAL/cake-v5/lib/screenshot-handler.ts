// lib/screenshot-handler.ts
// Called from flow-engine when customer sends an image.
// Checks if they have an order awaiting payment, saves screenshot reference,
// acknowledges customer, and alerts the shop owner.

import { sendText }    from "@/lib/sender"
import { createClient } from "@supabase/supabase-js"

function db() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function handlePaymentScreenshot(phone: string, mediaId: string) {
  const { data: order } = await db()
    .from("orders")
    .select("order_id, customer_name, advance, status")
    .eq("phone", phone)
    .in("status", ["bill_sent", "advance_pending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  // No pending payment order — ignore (could be any unrelated image)
  if (!order) return

  // Save media ID reference so staff can view it in CRM
  await db()
    .from("orders")
    .update({
      payment_screenshot_media_id: mediaId,
      status:     "screenshot_received",
      updated_at: new Date().toISOString(),
    })
    .eq("order_id", order.order_id)

  // Acknowledge customer warmly
  await sendText(phone,
`🙏 *Thank you, ${order.customer_name}!*

We've received your payment screenshot for *Order #${order.order_id}*.

Our team is verifying the payment right now and will confirm your booking within *15 minutes*.

Once verified you'll receive a booking confirmation message with all your order details! 🎂✨

Any questions? Call us: *+91 98765 43210*`)

  // Alert shop owner
  const owner = process.env.OWNER_PHONE?.replace(/\D/g, "")
  if (owner) {
    await sendText(owner,
`🔔 *Payment Screenshot Received!*

Order: *#${order.order_id}*
Customer: ${order.customer_name}
Phone: ${phone}
Amount expected: ₹${order.advance}

✅ Please check your GPay/PhonePe app to verify the payment, then add tag *payment_received* in CRM to confirm the customer's slot.`)
  }
}

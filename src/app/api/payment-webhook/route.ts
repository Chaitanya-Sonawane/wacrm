// app/api/payment-webhook/route.ts
// Razorpay calls this URL when a payment succeeds.
// Updates order status in DB, tags the CRM contact, and notifies customer + owner.

import { NextRequest, NextResponse } from "next/server"
import crypto from "crypto"
import { createClient } from "@supabase/supabase-js"

const RAZORPAY_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET!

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

export async function POST(req: NextRequest) {
  const body = await req.text()
  const signature = req.headers.get("x-razorpay-signature") ?? ""

  // ── Verify Razorpay signature ──────────────────────────────
  const expectedSig = crypto
    .createHmac("sha256", RAZORPAY_SECRET)
    .update(body)
    .digest("hex")

  if (expectedSig !== signature) {
    console.warn("Invalid Razorpay signature")
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 })
  }

  const event = JSON.parse(body)

  if (event.event !== "payment.captured") {
    return NextResponse.json({ status: "ignored" })
  }

  const payment  = event.payload.payment.entity
  const notes    = payment.notes ?? {}
  const orderId  = notes.order_id
  const phone    = notes.phone
  const amountPaid = payment.amount / 100  // paise → rupees

  if (!orderId || !phone) {
    console.warn("Missing order_id or phone in payment notes:", notes)
    return NextResponse.json({ status: "missing_notes" })
  }

  try {
    // ── 1. Update order in DB ──────────────────────────────
    await supabase
      .from("orders")
      .update({
        payment_status: "advance_paid",
        advance_paid_amount: amountPaid,
        payment_id: payment.id,
        status: "confirmed",
        updated_at: new Date().toISOString(),
      })
      .eq("order_id", orderId)

    // ── 2. Tag contact in CRM ──────────────────────────────
    await fetch(`${process.env.CRM_API_URL}/api/contacts/tag`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.CRM_API_SECRET}`,
      },
      body: JSON.stringify({
        phone,
        tags_to_add: ["payment_received", "payment_done"],
        tags_to_remove: ["order_in_progress"],
      }),
    })

    // ── 3. Confirm to customer ─────────────────────────────
    const cleanPhone = phone.replace(/\D/g, "")
    await sendText(cleanPhone,
`✅ *Payment Received!*

Thank you! Your advance payment of *₹${amountPaid}* has been confirmed.

Your slot is locked and our bakers are getting started! 🎂

*Order #${orderId}*

We'll notify you as soon as your cake is ready. 🙏`)

    // ── 4. Notify shop owner ───────────────────────────────
    const ownerPhone = process.env.OWNER_PHONE?.replace(/\D/g, "")
    if (ownerPhone) {
      await sendText(ownerPhone,
`🔔 *Payment received for Order #${orderId}*

Amount: ₹${amountPaid}
Customer: ${phone}
Payment ID: ${payment.id}

Please start preparing the order! 🎂`)
    }

    return NextResponse.json({ success: true })

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error("Payment webhook error:", err)
    return NextResponse.json({ error: "Webhook processing failed", detail: message }, { status: 500 })
  }
}

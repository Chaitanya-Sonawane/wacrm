// app/api/generate-bill/route.ts
// Staff POSTs order data → PDF with QR generated → uploaded to Supabase
// → sent to customer as document + text message with screenshot instructions.
// NO Razorpay. Payment is UPI QR scan → customer sends screenshot back.

import { NextRequest, NextResponse } from "next/server"
import { spawn } from "child_process"
import { createClient } from "@supabase/supabase-js"
import path from "path"
import fs from "fs"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

async function uploadToMeta(fileBuffer: Buffer, filename: string): Promise<string> {
  const BASE_URL = "https://graph.facebook.com/v19.0"
  const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID!
  const TOKEN    = process.env.WHATSAPP_ACCESS_TOKEN!

  const form = new FormData()
  form.append("messaging_product", "whatsapp")
  form.append("type", "application/pdf")
  form.append("file", new Blob([fileBuffer], { type: "application/pdf" }), filename)

  const res = await fetch(`${BASE_URL}/${PHONE_ID}/media`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: form,
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`Meta media upload error ${res.status}: ${body}`)
  }
  const json = await res.json()
  return json.id as string
}

async function sendDocument(to: string, mediaId: string, filename: string, caption = "") {
  const BASE_URL = "https://graph.facebook.com/v19.0"
  const PHONE_ID = process.env.WHATSAPP_PHONE_NUMBER_ID!
  const TOKEN    = process.env.WHATSAPP_ACCESS_TOKEN!
  const res = await fetch(`${BASE_URL}/${PHONE_ID}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to,
      type: "document",
      document: { id: mediaId, filename, caption },
    }),
  })
  if (!res.ok) {
    const body = await res.text()
    throw new Error(`WA send error ${res.status}: ${body}`)
  }
  return res.json()
}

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
  const authHeader = req.headers.get("Authorization")
  if (authHeader !== `Bearer ${process.env.INTERNAL_API_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const order = await req.json()

  const required = ["order_id", "customer_name", "customer_phone", "cake_type"]
  for (const field of required) {
    if (!order[field]) return NextResponse.json({ error: `Missing: ${field}` }, { status: 400 })
  }

  // Ensure delivery_date has a fallback so it never blocks bill generation
  if (!order.delivery_date && order.delivery_datetime) {
    order.delivery_date = order.delivery_datetime
  }
  order.delivery_date = order.delivery_date || 'TBD'

  try {
    // ── 1. Generate PDF with embedded QR ─────────────────
    const tmpPath = `/tmp/bill_${order.order_id}.pdf`
    const scriptPath = path.join(process.cwd(), "src/lib/generate_bill_with_qr.py")

    // Use spawn to avoid shell injection from order data containing quotes
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("python3", [scriptPath, JSON.stringify(order), tmpPath])
      let stderr = ""
      proc.stderr.on("data", (d: Buffer) => { stderr += d.toString() })
      proc.on("close", (code: number) => {
        if (code !== 0) reject(new Error(`Python script failed (exit ${code}): ${stderr}`))
        else resolve()
      })
      proc.on("error", reject)
    })

    // ── 2. Upload PDF to Supabase Storage ─────────────────
    const fileBuffer = fs.readFileSync(tmpPath)
    const storagePath = `bills/${order.order_id}.pdf`

    const { error: uploadError } = await supabase.storage
      .from("cake-bills")
      .upload(storagePath, fileBuffer, { contentType: "application/pdf", upsert: true })
    if (uploadError) throw uploadError

    const { data: urlData } = supabase.storage.from("cake-bills").getPublicUrl(storagePath)
    const billUrl = urlData.publicUrl

    // ── 3. Upload PDF to Meta, then send to customer ─────
    const phone = order.customer_phone.replace(/\D/g, "")
    const filename = `AmitBakery_Bill_${order.order_id}.pdf`
    const mediaId = await uploadToMeta(fileBuffer, filename)

    const docResult = await sendDocument(phone, mediaId, filename,
      `Your order bill is ready! Open to see the payment QR code 🎂`)

    await new Promise(r => setTimeout(r, 1500))

    const paymentText =
`Your bill is ready, ${order.customer_name}! 🎉

*Order #${order.order_id}*

💰 *Advance to pay: Rs. ${order.advance}*
(50% of total Rs. ${order.total})

*How to pay:*
1️⃣ Open the PDF bill above
2️⃣ Scan the QR code with GPay / PhonePe / Paytm / BHIM
3️⃣ Pay *Rs. ${order.advance}*
4️⃣ Take a *screenshot* of the payment confirmation
5️⃣ Send that screenshot *back here* on WhatsApp

Once we receive your screenshot, your cake slot is confirmed! 🎂

Questions? Call us: *+91 98765 43210*`

    const textResult = await sendText(phone, paymentText)

    // ── 4. Persist outbound messages to DB so inbox shows them ───
    // Look up the conversation for this contact so we can link messages.
    const contactPhone = "+" + phone
    const { data: contactRow } = await supabase
      .from("contacts")
      .select("id")
      .eq("phone", contactPhone)
      .maybeSingle()

    if (contactRow?.id) {
      const { data: convRow } = await supabase
        .from("conversations")
        .select("id")
        .eq("contact_id", contactRow.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()

      if (convRow?.id) {
        const now = new Date().toISOString()
        await supabase.from("messages").insert([
          {
            conversation_id: convRow.id,
            sender_type:     "bot",
            content_type:    "document",
            content_text:    filename,
            media_url:       billUrl,
            message_id:      docResult?.messages?.[0]?.id ?? null,
            status:          "sent",
            created_at:      now,
          },
          {
            conversation_id: convRow.id,
            sender_type:     "bot",
            content_type:    "text",
            content_text:    paymentText,
            message_id:      textResult?.messages?.[0]?.id ?? null,
            status:          "sent",
            created_at:      new Date(Date.now() + 1600).toISOString(),
          },
        ])
      }
    }

    // ── 5. Update order with pricing + bill URL ───────────────
    await supabase
      .from("cake_shop_orders")
      .update({
        bill_url:         billUrl,
        status:           "bill_sent",
        total_amount:     Number(order.total)    || null,
        advance_amount:   Number(order.advance)  || null,
        remaining_amount: Number(order.balance)  || null,
        updated_at:       new Date().toISOString(),
      })
      .eq("order_id", order.order_id)

    fs.unlinkSync(tmpPath)
    return NextResponse.json({ success: true, bill_url: billUrl })

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error("Bill generation error:", err)
    return NextResponse.json({ error: "Bill generation failed", detail: message }, { status: 500 })
  }
}

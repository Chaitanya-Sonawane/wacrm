// app/api/generate-bill/route.ts
// Internal API — called by flow-engine after order confirmation.
// Generates PDF with embedded UPI QR → uploads to Supabase → sends to customer.

import { NextRequest, NextResponse } from "next/server"
import { exec }        from "child_process"
import { promisify }   from "util"
import { createClient } from "@supabase/supabase-js"
import { sendText, sendDocument } from "@/lib/sender"
import path from "path"
import fs   from "fs"

const execAsync = promisify(exec)

function db() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

export async function POST(req: NextRequest) {
  // Internal auth check
  if (req.headers.get("Authorization") !== `Bearer ${process.env.INTERNAL_API_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const order = await req.json()

  // Required minimum fields
  const required = ["order_id","customer_name","customer_phone","cake_type"]
  for (const f of required) {
    if (!order[f]) return NextResponse.json({ error: `Missing: ${f}` }, { status: 400 })
  }

  // Fill defaults for fields staff hasn't set yet
  const billOrder = {
    order_id:         order.order_id,
    customer_name:    order.customer_name,
    customer_phone:   order.customer_phone,
    order_date:       new Date().toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" }),
    delivery_date:    order.delivery_datetime?.split(",")[0]?.trim() ?? order.delivery_date ?? "TBC",
    delivery_time:    order.delivery_datetime?.split(",")[1]?.trim() ?? order.delivery_time ?? "",
    delivery_mode:    order.delivery_mode     ?? "TBC",
    delivery_address: order.address           ?? order.delivery_address ?? (order.delivery_mode === "Shop Pickup" ? "Shop Pickup" : "TBC"),
    cake_message:     order.cake_message      ?? "",
    items: [
      {
        name: order.cake_type,
        sub:  order.occasion ? `For: ${order.occasion}` : "",
        qty:  1,
        amount: order.subtotal ? `Rs. ${order.subtotal}` : "As quoted",
      },
      ...(order.cake_message ? [{
        name: "Cake message writing",
        sub:  `"${order.cake_message}"`,
        qty:  1,
        amount: "FREE",
      }] : []),
      ...(order.delivery_mode === "Home Delivery" ? [{
        name: "Delivery charge",
        sub:  order.delivery_address ?? "",
        qty:  1,
        amount: "Rs. 100",
      }] : []),
    ],
    subtotal:       order.subtotal      ?? "TBC",
    gst:            order.gst           ?? "TBC",
    discount:       order.discount      ?? "0",
    total:          order.total         ?? "TBC",
    advance:        order.advance       ?? "TBC",
    balance:        order.balance       ?? "TBC",
    payment_status: order.payment_status ?? "Pending",
  }

  const tmpPath    = `/tmp/bill_${billOrder.order_id}.pdf`
  const scriptPath = path.join(process.cwd(), "lib", "generate_bill_with_qr.py")

  try {
    // ── 1. Generate PDF ───────────────────────────────────────
    const jsonArg = JSON.stringify(billOrder).replace(/'/g, "'\\''")
    await execAsync(`python3 '${scriptPath}' '${jsonArg}' '${tmpPath}'`)

    // ── 2. Upload to Supabase Storage ─────────────────────────
    const buf         = fs.readFileSync(tmpPath)
    const storagePath = `bills/${billOrder.order_id}.pdf`

    const { error: upErr } = await db().storage
      .from("cake-bills")
      .upload(storagePath, buf, { contentType: "application/pdf", upsert: true })
    if (upErr) throw upErr

    const { data: urlData } = db().storage.from("cake-bills").getPublicUrl(storagePath)
    const billUrl = urlData.publicUrl

    // ── 3. Send to customer ───────────────────────────────────
    const phone = order.customer_phone.replace(/\D/g, "")

    // Send PDF first
    await sendDocument(
      phone,
      billUrl,
      `[YourShopName]_Bill_${billOrder.order_id}.pdf`,
      `Your order bill is here! Open to see the UPI payment QR code 🎂`
    )

    // Small pause so PDF arrives before the text
    await new Promise(r => setTimeout(r, 1800))

    // Payment instructions message
    await sendText(phone,
`📄 *Your Bill is Ready!*

*Order #${billOrder.order_id}*
🎂 ${billOrder.items[0].name}
📅 ${billOrder.delivery_date} ${billOrder.delivery_time}

━━━━━━━━━━━━━━━━━━
💰 *Total: ₹${billOrder.total}*
💳 *Advance (50%): ₹${billOrder.advance}*
━━━━━━━━━━━━━━━━━━

*How to pay in 4 easy steps:*
1️⃣ Open the PDF bill above
2️⃣ Scan the QR code with GPay / PhonePe / Paytm / BHIM
3️⃣ Pay ₹${billOrder.advance}
4️⃣ Send a *screenshot back here* to confirm your slot

Once we receive your screenshot — your cake is locked in and the baking begins! 🎂🎉

Questions? 📞 *+91 98765 43210*`)

    // ── 4. Update order status ────────────────────────────────
    await db()
      .from("orders")
      .update({ bill_url: billUrl, status: "bill_sent", updated_at: new Date().toISOString() })
      .eq("order_id", billOrder.order_id)

    fs.unlinkSync(tmpPath)
    return NextResponse.json({ success: true, bill_url: billUrl })

  } catch (err: any) {
    console.error("Bill generation error:", err)
    // Even if bill generation fails, notify staff
    const ownerPhone = process.env.OWNER_PHONE?.replace(/\D/g, "")
    if (ownerPhone) {
      await sendText(ownerPhone,
        `⚠️ Bill auto-generation failed for Order #${order.order_id}\nPlease generate manually.\nError: ${err.message}`
      ).catch(() => {})
    }
    return NextResponse.json({ error: "Bill generation failed", detail: err.message }, { status: 500 })
  }
}

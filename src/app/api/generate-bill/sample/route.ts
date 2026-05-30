// GET /api/generate-bill/sample
// Returns a sample bill PDF for visual testing — no auth, no DB writes.
// Remove this file before going to production.

import { NextResponse } from "next/server"
import { spawn } from "child_process"
import path from "path"
import fs from "fs"

export async function GET() {
  const tmpPath = `/tmp/sample_bill_test.pdf`
  const scriptPath = path.join(process.cwd(), "src/lib/generate_bill_with_qr.py")

  const sampleOrder = {
    order_id:         "CS-SAMPLE-0001",
    customer_name:    "Rahul Sharma",
    customer_phone:   "+91 98765 43210",
    delivery_date:    "28 June 2026, 7:00 PM",
    delivery_time:    "7:00 PM",
    delivery_mode:    "Home Delivery",
    delivery_address: "Baner, near D-Mart, Pune",
    cake_message:     "Happy Birthday Riya!",
    items: [
      { name: "Red Velvet",          sub: "1kg, Eggless", qty: 1, amount: "Rs. 1,550" },
      { name: "Home Delivery charge", sub: "",            qty: 1, amount: "Rs. 100"   },
    ],
    subtotal: "1650",
    gst:      "83",
    discount: "0",
    total:    "1733",
    advance:  "867",
    balance:  "866",
    payment_status: "Pending",
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const proc = spawn("python3", [scriptPath, JSON.stringify(sampleOrder), tmpPath])
      let stderr = ""
      proc.stderr.on("data", (d: Buffer) => { stderr += d.toString() })
      proc.on("close", (code: number) => {
        if (code !== 0) reject(new Error(`Python failed (exit ${code}): ${stderr}`))
        else resolve()
      })
      proc.on("error", reject)
    })

    const fileBuffer = fs.readFileSync(tmpPath)
    fs.unlinkSync(tmpPath)

    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type":        "application/pdf",
        "Content-Disposition": 'inline; filename="AmitBakery_Sample_Bill.pdf"',
      },
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}

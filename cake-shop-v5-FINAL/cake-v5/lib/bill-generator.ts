// lib/bill-generator.ts
// Internal helper — triggers the generate-bill API route.
// Called from flow-engine after order confirmation.

const BASE   = () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
const SECRET = () => process.env.INTERNAL_API_SECRET!

export interface BillPayload {
  order_id:          string
  customer_name:     string
  customer_phone:    string
  cake_type:         string
  occasion?:         string
  delivery_datetime?: string
  delivery_date?:    string
  delivery_time?:    string
  delivery_mode?:    string
  address?:          string
  delivery_address?: string
  cake_message?:     string
  subtotal?:         string
  gst?:              string
  discount?:         string
  total?:            string
  advance?:          string
  balance?:          string
  payment_status?:   string
}

export async function generateBillAndUpload(payload: BillPayload): Promise<void> {
  const res = await fetch(`${BASE()}/api/generate-bill`, {
    method:  "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${SECRET()}`,
    },
    body: JSON.stringify(payload),
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(`Bill API failed ${res.status}: ${JSON.stringify(err)}`)
  }
}

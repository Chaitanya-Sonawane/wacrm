// app/api/bot/webhook/route.ts
// Internal endpoint called by the WhatsApp webhook when a message
// matches the cake shop bot trigger (keyword: ORDER / first message).
// The main WhatsApp webhook POSTs here after extracting the message.

import { NextRequest, NextResponse } from "next/server"
import { handleIncomingMessage } from "@/lib/bot/flow-engine"

export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("Authorization")
  if (authHeader !== `Bearer ${process.env.INTERNAL_API_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const body = await request.json().catch(() => null)
  if (!body?.from || body?.text === undefined) {
    return NextResponse.json({ error: "Missing from or text" }, { status: 400 })
  }

  // Fire-and-forget — ack immediately so callers don't time out
  handleIncomingMessage({
    from: body.from,
    text: body.text,
    msgId: body.msgId ?? "",
    mediaId: body.mediaId,
  }).catch((err: unknown) => console.error("[bot/webhook] error:", err))

  return NextResponse.json({ status: "ok" })
}

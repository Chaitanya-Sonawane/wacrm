// app/api/webhook/route.ts
// Meta Cloud API webhook — receives ALL incoming WhatsApp events.
// Returns 200 immediately, processes async to stay under Meta's 5s timeout.

import { NextRequest, NextResponse } from "next/server"
import { handleIncomingMessage } from "@/lib/flow-engine"

const VERIFY_TOKEN = process.env.WHATSAPP_VERIFY_TOKEN!

// ── GET — one-time webhook verification ──────────────────────
export async function GET(req: NextRequest) {
  const p = new URL(req.url).searchParams
  if (
    p.get("hub.mode")         === "subscribe" &&
    p.get("hub.verify_token") === VERIFY_TOKEN
  ) {
    console.log("✅ WhatsApp webhook verified")
    return new NextResponse(p.get("hub.challenge"), { status: 200 })
  }
  return new NextResponse("Forbidden", { status: 403 })
}

// ── POST — receive messages ───────────────────────────────────
export async function POST(req: NextRequest) {
  let body: any
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 })
  }

  if (body.object !== "whatsapp_business_account") {
    return NextResponse.json({ status: "ignored" })
  }

  try {
    const value   = body.entry?.[0]?.changes?.[0]?.value
    const message = value?.messages?.[0]

    if (!message) {
      // Could be a status update (delivered/read) — ignore
      return NextResponse.json({ status: "no_message" })
    }

    const from   = message.from   // customer's phone e.g. "919876543210"
    const msgId  = message.id
    const type   = message.type   // text | interactive | image | document | audio

    let text    = ""
    let mediaId = ""

    if (type === "text") {
      text = message.text?.body?.trim() ?? ""

    } else if (type === "interactive") {
      // Button tap or list selection — extract the reply id as text
      const reply = message.interactive?.button_reply
               ?? message.interactive?.list_reply
      text = reply?.id ?? ""

    } else if (type === "image") {
      mediaId = message.image?.id ?? ""
      text    = "__IMAGE__"

    } else if (type === "document") {
      mediaId = message.document?.id ?? ""
      text    = "__DOC__"

    } else if (type === "audio") {
      // Voice note — acknowledge but can't process
      text = "__AUDIO__"
    }

    // Process asynchronously — Meta needs 200 within 5 seconds
    handleIncomingMessage({ from, text, msgId, mediaId }).catch(err => {
      console.error(`[webhook] Error processing msg from ${from}:`, err)
    })

    return NextResponse.json({ status: "ok" })

  } catch (err) {
    console.error("[webhook] Unhandled error:", err)
    // Still return 200 — returning 4xx/5xx causes Meta to retry
    return NextResponse.json({ status: "error_handled" })
  }
}

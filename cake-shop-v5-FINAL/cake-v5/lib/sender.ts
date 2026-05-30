// lib/sender.ts
// Every outgoing WhatsApp message goes through here.
// Uses Meta Cloud API v19.0

const BASE    = "https://graph.facebook.com/v19.0"
const PHONE   = () => process.env.WHATSAPP_PHONE_NUMBER_ID!
const TOKEN   = () => process.env.WHATSAPP_ACCESS_TOKEN!

async function call(payload: object) {
  const res = await fetch(`${BASE}/${PHONE()}/messages`, {
    method:  "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN()}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    console.error("WA send error:", res.status, JSON.stringify(err))
    throw new Error(`WA API ${res.status}: ${JSON.stringify(err)}`)
  }
  return res.json()
}

// ── Plain text ────────────────────────────────────────────────
export async function sendText(to: string, body: string) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body, preview_url: false },
  })
}

// ── Quick-reply buttons (max 3 buttons, title max 20 chars) ───
export async function sendButtons(
  to:       string,
  bodyText: string,
  buttons:  { id: string; title: string }[]
) {
  // WhatsApp button titles: max 20 chars — truncate silently
  const safe = buttons.slice(0, 3).map(b => ({
    type:  "reply",
    reply: { id: b.id, title: b.title.slice(0, 20) },
  }))
  return call({
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type:   "button",
      body:   { text: bodyText },
      action: { buttons: safe },
    },
  })
}

// ── Interactive list message (up to 10 rows per section) ──────
export async function sendList(
  to:          string,
  bodyText:    string,
  buttonLabel: string,
  sections:    { title: string; rows: { id: string; title: string; description?: string }[] }[]
) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type:   "list",
      body:   { text: bodyText },
      action: { button: buttonLabel.slice(0, 20), sections },
    },
  })
}

// ── Document / PDF ────────────────────────────────────────────
export async function sendDocument(
  to:          string,
  documentUrl: string,
  filename:    string,
  caption:     string = ""
) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "document",
    document: { link: documentUrl, filename, caption },
  })
}

// ── Image by URL ──────────────────────────────────────────────
export async function sendImage(to: string, url: string, caption = "") {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "image",
    image: { link: url, caption },
  })
}

// ── WhatsApp template (pre-approved) ─────────────────────────
export async function sendTemplate(
  to:         string,
  name:       string,
  language:   string = "en",
  components: object[] = []
) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: { name, language: { code: language }, components },
  })
}

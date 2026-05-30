// lib/bot/sender.ts
// Outgoing WhatsApp messages for the cake shop bot.

const BASE_URL = "https://graph.facebook.com/v19.0"

function phoneId() { return process.env.WHATSAPP_PHONE_NUMBER_ID! }
function token()   { return process.env.WHATSAPP_ACCESS_TOKEN! }

async function call(payload: object) {
  const res = await fetch(`${BASE_URL}/${phoneId()}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token()}`,
    },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const err = await res.json()
    console.error("WA send error:", JSON.stringify(err))
    throw new Error(`WA API error ${res.status}`)
  }
  return res.json()
}

export async function sendText(to: string, text: string) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "text",
    text: { body: text, preview_url: false },
  })
}

export async function sendDocument(
  to: string,
  documentUrl: string,
  filename: string,
  caption = ""
) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "document",
    document: { link: documentUrl, filename, caption },
  })
}

export async function sendButtons(
  to: string,
  bodyText: string,
  headerText: string,
  buttons: { id: string; title: string }[]
) {
  return call({
    messaging_product: "whatsapp",
    to,
    type: "interactive",
    interactive: {
      type: "button",
      body: { text: bodyText },
      action: {
        buttons: buttons.map((b) => ({
          type: "reply",
          reply: { id: b.id, title: b.title },
        })),
      },
    },
  })
}

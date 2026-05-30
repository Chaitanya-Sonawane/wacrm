// lib/bot/flow-engine.ts
// Cake shop conversation brain. Stateful, session-driven.

import { sendText, sendButtons } from "./sender"
import { getSession, setSession, clearSession } from "./session"
import { sendFullMenu } from "./menu-whatsapp"
import { MENU_SECTIONS } from "@/lib/automations/menu-data"
import { createClient } from "@supabase/supabase-js"

function supabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

const ALL_ITEM_NAMES = MENU_SECTIONS.flatMap(sec =>
  sec.items.map(item => item.name.toLowerCase())
)

export interface IncomingMsg {
  from: string
  text: string
  msgId: string
  mediaId?: string
}

function norm(text: string) {
  return text.toLowerCase().trim().replace(/[.,!?]/g, "")
}

function matches(text: string, ...keywords: string[]) {
  const t = norm(text)
  return keywords.some(k => t === k || t.includes(k))
}

async function saveOrder(data: Record<string, string> & { phone: string }): Promise<string> {
  const orderId = `ORD-${Date.now()}`
  await supabase().from("orders").insert({
    order_id: orderId,
    phone: data.phone,
    customer_name: data.customer_name ?? "",
    cake_type: data.cake_type ?? "",
    occasion: data.occasion ?? "",
    delivery_date: data.delivery_datetime ?? "",
    delivery_mode: data.delivery_mode ?? "",
    address: data.address ?? null,
    cake_message: data.cake_message ?? null,
    status: "pending",
    created_at: new Date().toISOString(),
  })
  return orderId
}

async function getOrderByPhone(phone: string) {
  const { data } = await supabase()
    .from("orders")
    .select("*")
    .eq("phone", phone)
    .order("created_at", { ascending: false })
    .limit(1)
    .single()
  return data ?? null
}

export async function handleIncomingMessage(msg: IncomingMsg) {
  const { from, text, mediaId } = msg
  const session = await getSession(from)
  const step = session?.step ?? "start"
  const data = session?.data ?? {}

  // Handle payment screenshots
  if (text === "__IMAGE__" && mediaId) {
    const { handlePaymentScreenshot } = await import("./screenshot-handler")
    await handlePaymentScreenshot(from, mediaId)
    return
  }

  if (matches(text, "cancel", "restart", "reset", "start over")) {
    await clearSession(from)
    await sendText(from, MESSAGES.restart)
    return
  }
  if (matches(text, "help", "support", "agent", "human")) {
    await sendText(from, MESSAGES.help)
    return
  }

  switch (step) {
    case "start":                return handleStart(from, text, data)
    case "awaiting_menu_confirm": return handleMenuConfirm(from, text, data)
    case "awaiting_occasion":    return handleOccasion(from, text, data)
    case "awaiting_cake_choice": return handleCakeChoice(from, text, data)
    case "awaiting_datetime":    return handleDatetime(from, text, data)
    case "awaiting_delivery_mode": return handleDeliveryMode(from, text, data)
    case "awaiting_address":     return handleAddress(from, text, data)
    case "awaiting_message":     return handleCakeMessage(from, text, data)
    case "awaiting_name":        return handleName(from, text, data)
    case "awaiting_confirm":     return handleConfirm(from, text, data)
    case "order_submitted":
      await sendText(from, MESSAGES.orderAlreadySubmitted)
      return
    default:
      await setSession(from, "start")
      return handleStart(from, text, data)
  }
}

async function handleStart(from: string, text: string, data: Record<string, string>) {
  if (matches(text, "order", "book", "2", "place order", "want cake", "buy", "cake")) {
    await setSession(from, "awaiting_occasion", data)
    await sendText(from, MESSAGES.occasionAsk)
    return
  }
  if (matches(text, "1", "menu", "yes", "ya", "haan", "show menu", "catalogue", "ok", "sure",
              "hi", "hello", "hey", "namaste", "helo", "hii", "hai")) {
    await setSession(from, "awaiting_menu_confirm", data)
    await sendFullMenu(from)
    return
  }
  if (matches(text, "track", "3", "status", "my order")) {
    const order = await getOrderByPhone(from)
    await sendText(from, order ? MESSAGES.trackOrder(order) : MESSAGES.noActiveOrder)
    return
  }
  if (matches(text, "custom", "design", "photo", "theme")) {
    await setSession(from, "awaiting_occasion", { ...data, cake_type: "Custom Design" })
    await sendText(from, MESSAGES.customCake)
    return
  }
  await setSession(from, "awaiting_menu_confirm")
  await sendButtons(from, MESSAGES.welcome, "What would you like?", [
    { id: "btn_menu",  title: "🎂 See Menu" },
    { id: "btn_order", title: "📋 Place Order" },
    { id: "btn_track", title: "📦 Track Order" },
  ])
}

async function handleMenuConfirm(from: string, text: string, data: Record<string, string>) {
  const selectedCakeName = ALL_ITEM_NAMES.find(n => norm(text).includes(n))
  if (selectedCakeName) {
    let displayName = text.trim()
    for (const sec of MENU_SECTIONS) {
      const found = sec.items.find(i => i.name.toLowerCase() === selectedCakeName)
      if (found) { displayName = found.name; break }
    }
    await setSession(from, "awaiting_occasion", { ...data, cake_type: displayName })
    await sendText(from, MESSAGES.cakeSelectedFromMenu(displayName))
    return
  }
  if (matches(text, "order", "yes", "ya", "haan", "book", "2", "want to order", "place order", "btn_order")) {
    await setSession(from, "awaiting_occasion", data)
    await sendText(from, MESSAGES.occasionAsk)
    return
  }
  if (matches(text, "menu", "1", "show", "catalogue", "btn_menu")) {
    await sendFullMenu(from)
    return
  }
  if (matches(text, "track", "3", "status", "my order", "btn_track")) {
    const order = await getOrderByPhone(from)
    await sendText(from, order ? MESSAGES.trackOrder(order) : MESSAGES.noActiveOrder)
    return
  }
  if (matches(text, "custom", "design", "photo", "theme")) {
    await setSession(from, "awaiting_occasion", { ...data, cake_type: "Custom Design" })
    await sendText(from, MESSAGES.customCake)
    return
  }
  await sendButtons(from, MESSAGES.menuNudge, "Choose an option", [
    { id: "btn_order", title: "📋 Place an Order" },
    { id: "btn_menu",  title: "🎂 See Menu Again" },
    { id: "btn_help",  title: "💬 Talk to Us" },
  ])
}

async function handleOccasion(from: string, text: string, data: Record<string, string>) {
  const occasionMap: Record<string, string> = {
    "1": "Birthday 🎂", "2": "Anniversary 💑", "3": "Wedding 💍",
    "4": "Baby Shower 🍼", "5": "Corporate Event 💼", "6": "Just Because 🌸",
  }
  const occasion = occasionMap[norm(text)] ?? text
  await setSession(from, "awaiting_cake_choice", { ...data, occasion })
  await sendText(from, MESSAGES.cakeChoiceAsk(occasion))
}

async function handleCakeChoice(from: string, text: string, data: Record<string, string>) {
  if (matches(text, "menu", "show menu", "see menu")) {
    await sendFullMenu(from)
    return
  }
  await setSession(from, "awaiting_datetime", { ...data, cake_type: text })
  await sendText(from, MESSAGES.datetimeAsk(text))
}

async function handleDatetime(from: string, text: string, data: Record<string, string>) {
  await setSession(from, "awaiting_delivery_mode", { ...data, delivery_datetime: text })
  await sendButtons(from, MESSAGES.deliveryModeAsk, "Choose", [
    { id: "btn_delivery", title: "🚚 Home Delivery" },
    { id: "btn_pickup",   title: "🏪 Shop Pickup" },
  ])
}

async function handleDeliveryMode(from: string, text: string, data: Record<string, string>) {
  const isDelivery = matches(text, "delivery", "home", "btn_delivery", "deliver", "1")
  const mode = isDelivery ? "Home Delivery" : "Shop Pickup"
  const newData = { ...data, delivery_mode: mode }
  if (isDelivery) {
    await setSession(from, "awaiting_address", newData)
    await sendText(from, MESSAGES.addressAsk)
  } else {
    await setSession(from, "awaiting_message", newData)
    await sendText(from, MESSAGES.pickupConfirm + "\n\n" + MESSAGES.cakeMsgAsk)
  }
}

async function handleAddress(from: string, text: string, data: Record<string, string>) {
  await setSession(from, "awaiting_message", { ...data, address: text })
  await sendText(from, MESSAGES.cakeMsgAsk)
}

async function handleCakeMessage(from: string, text: string, data: Record<string, string>) {
  const msg = matches(text, "skip", "no", "none", "nahi", "nope") ? "" : text
  await setSession(from, "awaiting_name", { ...data, cake_message: msg })
  await sendText(from, MESSAGES.nameAsk)
}

async function handleName(from: string, text: string, data: Record<string, string>) {
  const newData = { ...data, customer_name: text }
  await setSession(from, "awaiting_confirm", newData)
  await sendText(from, MESSAGES.orderSummary(newData))
}

async function handleConfirm(from: string, text: string, data: Record<string, string>) {
  if (matches(text, "confirm", "yes", "ya", "ok", "correct", "done", "submit", "haan", "bilkul", "sure")) {
    const orderId = await saveOrder({ phone: from, ...data })
    await setSession(from, "order_submitted", { ...data, order_id: orderId })
    await sendText(from, MESSAGES.orderReceived(data.customer_name))
    return
  }
  if (matches(text, "edit", "change", "modify", "wrong", "nahi", "no", "galat")) {
    await setSession(from, "awaiting_occasion", {})
    await sendText(from, MESSAGES.editRestart)
    return
  }
  await sendButtons(from, MESSAGES.confirmNudge, "Your choice", [
    { id: "btn_confirm", title: "✅ Confirm Order" },
    { id: "btn_edit",    title: "✏️ Edit Order" },
  ])
}

const MESSAGES = {
  welcome: `✨ *Welcome to Amit Bakery* ✨
_Where every cake is crafted with love_ 🎂💖

Thank you for reaching out! How can we sweeten your day? 👇`,

  restart: `No problem! Let's start fresh. 😊

Reply *MENU* to explore our cakes 🎂
Reply *ORDER* to place a booking 📋
Reply *TRACK* to check your order 📦`,

  help: `Our team is here for you! 🙏

A team member will respond within 30 minutes during business hours *(Mon–Sat, 9am–8pm)*.

Or call us directly: *+91 98765 43210*`,

  menuNudge: `Did you find something you love? 😊

Type the cake name to order it instantly, or choose below 👇`,

  customCake: `We love creating custom cakes! 🎨✨

Please tell us:
1️⃣ The occasion
2️⃣ Your theme or idea
3️⃣ Approximate budget
4️⃣ Delivery date needed

Our team will reply with a quote within *2 hours*! 🎂`,

  cakeSelectedFromMenu: (cake: string) =>
    `Great choice — *${cake}*! 🎂✨\n\nLet's get your order started!\n\n*What's the occasion?* 🎉\n\n1 — Birthday 🎂\n2 — Anniversary 💑\n3 — Wedding 💍\n4 — Baby Shower 🍼\n5 — Corporate Event 💼\n6 — Just Because 🌸\n\nReply with a number or type your occasion.`,

  occasionAsk: `🎉 *Wonderful! Let's create something special!*

*What's the occasion?*

1️⃣ Birthday 🎂
2️⃣ Anniversary 💑
3️⃣ Wedding 💍
4️⃣ Baby Shower 🍼
5️⃣ Corporate Event 💼
6️⃣ Just Because 🌸

Reply with a number or type your occasion.`,

  cakeChoiceAsk: (occasion: string) =>
    `A *${occasion}* cake — how exciting! 🥳\n\n*Which cake would you like?*\n\nPlease reply with the cake name and size.\nExample: _Red Velvet 1kg_\n\n_(Reply *MENU* anytime to see the full list)_`,

  datetimeAsk: (cake: string) =>
    `Excellent choice! *${cake}* — noted! 🎂\n\n*When do you need it?*\n\nPlease share the date and time.\nExample: _28 June, 7:00 PM_\n\n_We need at least 24 hours advance notice_ ⏰`,

  deliveryModeAsk: `Almost there! 😊\n\n*How would you like to receive your cake?* 👇`,

  addressAsk: `Perfect! Home delivery — we'll bring the celebration to you! 🚚\n\n*Please share your delivery address:*`,

  pickupConfirm: `Shop pickup confirmed! 🏪\n\n📍 *Amit Bakery*\nShop No. 4, ABC Complex, Pune — 411045\n⏰ Open: 9am – 8pm`,

  cakeMsgAsk: `*Any message you'd like written on the cake?* ✍️\n\nExample: _"Happy Birthday Riya!"_\nOr reply *SKIP* if you don't need one.`,

  nameAsk: `Lovely! 💝\n\n*Your name please?*`,

  orderSummary: (data: Record<string, string>) =>
    `Here's your order summary, *${data.customer_name}*! 📋\n\n` +
    `🎂 *Cake:* ${data.cake_type}\n` +
    `🎉 *Occasion:* ${data.occasion}\n` +
    `📅 *Date & Time:* ${data.delivery_datetime}\n` +
    `🚚 *Mode:* ${data.delivery_mode}\n` +
    (data.address ? `📍 *Address:* ${data.address}\n` : "") +
    (data.cake_message ? `✍️ *Message:* "${data.cake_message}"\n` : "") +
    `\nReply *CONFIRM* to submit ✅\nOr reply *EDIT* to change anything.`,

  orderReceived: (name: string) =>
    `🎊 *Order Submitted!*\n\nThank you *${name}*! We've received your order.\n\nOur team will send your bill with the payment QR within *15 minutes*. 🎂🙏`,

  editRestart: `No problem! Let's redo your order. 😊\n\n*What's the occasion?*\n\n1 — Birthday 🎂\n2 — Anniversary 💑\n3 — Wedding 💍\n4 — Baby Shower 🍼\n5 — Corporate 💼\n6 — Just Because 🌸`,

  confirmNudge: `Please confirm or edit your order 😊`,

  orderAlreadySubmitted: `Your order is already placed! 🎂\n\nOur team is preparing your bill — you'll receive it shortly.\n\nReply *TRACK* to check your order status\nOr call us: *+91 98765 43210*`,

  noActiveOrder: `We don't have an active order for this number yet.\n\nReply *ORDER* to place a new order 📋\nReply *MENU* to browse our cakes 🎂`,

  trackOrder: (order: Record<string, unknown>) =>
    `📦 *Your Order Status*\n\nOrder ID: *#${order.order_id}*\n🎂 ${order.cake_type}\n📅 ${order.delivery_date}\n\nStatus: *${order.status}*\n${order.status === "Ready" ? "🎉 Your cake is ready!" : "👩‍🍳 Our bakers are working on it with love!"}\n\nUrgent? Call: *+91 98765 43210*`,
}

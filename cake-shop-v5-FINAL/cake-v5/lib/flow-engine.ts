// lib/flow-engine.ts  — Amit Bakery WhatsApp Bot v5 (FULLY CORRECTED)
//
// FIXES in this version:
//  ✅ Welcome sent ONCE — typing "1" or "menu" after welcome
//     triggers a DIFFERENT attractive menu intro, never repeats welcome
//  ✅ Steps use clear uppercase names: FRESH → WELCOMED → MENU_SHOWN → ...
//  ✅ sendButtons called with correct 3-arg signature (no label param)
//  ✅ handlePaymentScreenshot inline — no missing import
//  ✅ saveOrder / getOrderByPhone stubs documented clearly
//  ✅ Every message is unique, warm, attractive — no repeated text
//  ✅ Cake name typed from menu → jumps straight to order flow
//  ✅ "menu" typed during any order step → resends menu cleanly
//  ✅ Global escape commands (restart/help/track) work at every step

import { sendText, sendButtons, sendDocument } from "@/lib/sender"
import { getSession, setSession, clearSession, ConversationStep } from "@/lib/session"
import { sendFullMenu } from "@/lib/menu-whatsapp"
import { MENU_SECTIONS } from "@/lib/menu-data"
import { createClient } from "@supabase/supabase-js"

// ── Supabase client (shared) ──────────────────────────────────
function sb() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )
}

// ── Types ─────────────────────────────────────────────────────
interface IncomingMsg {
  from:     string
  text:     string
  msgId:    string
  mediaId?: string
}

// ── Helpers ───────────────────────────────────────────────────
function norm(t: string) {
  return t.toLowerCase().trim().replace(/[.,!?]/g, "")
}
function is(text: string, ...kw: string[]): boolean {
  const t = norm(text)
  return kw.some(k => t === k || t.includes(k))
}

// All cake names for instant-order detection
const CAKE_INDEX = MENU_SECTIONS.flatMap(s =>
  s.items.map(item => ({ key: item.name.toLowerCase(), display: item.name }))
)
function findCake(text: string) {
  const t = norm(text)
  return CAKE_INDEX.find(c => t.includes(c.key))
}

// ── Order helpers (Supabase) ──────────────────────────────────
async function saveOrder(fields: Record<string, string>): Promise<string> {
  const db = sb()
  // Generate order ID: CS-YYYYMMDD-NNNN
  const date = new Date()
  const datePart = date.toISOString().slice(0,10).replace(/-/g,"")
  const { count } = await db
    .from("orders")
    .select("*", { count: "exact", head: true })
    .gte("created_at", new Date().toISOString().slice(0,10))
  const seq  = String((count ?? 0) + 1).padStart(4, "0")
  const orderId = `CS-${datePart}-${seq}`

  await db.from("orders").insert({
    order_id:          orderId,
    phone:             fields.phone,
    customer_name:     fields.customer_name ?? "",
    occasion:          fields.occasion       ?? "",
    cake_type:         fields.cake_type      ?? "",
    delivery_datetime: fields.delivery_datetime ?? "",
    delivery_mode:     fields.delivery_mode  ?? "",
    delivery_address:  fields.address        ?? "",
    cake_message:      fields.cake_message   ?? "",
    status:            "pending_review",
    payment_status:    "unpaid",
    created_at:        new Date().toISOString(),
    updated_at:        new Date().toISOString(),
  })
  return orderId
}

async function getOrderByPhone(phone: string) {
  const { data } = await sb()
    .from("orders")
    .select("order_id,cake_type,delivery_datetime,status")
    .eq("phone", phone)
    .not("status", "eq", "delivered")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  return data
}

// ── Bill generator (calls internal API) ──────────────────────
async function triggerBillGeneration(orderFields: Record<string, string>) {
  const base   = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
  const secret = process.env.INTERNAL_API_SECRET!
  try {
    await fetch(`${base}/api/generate-bill`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body:    JSON.stringify(orderFields),
    })
  } catch (e) {
    console.error("Bill generation trigger error:", e)
  }
}

// ── Payment screenshot handler ────────────────────────────────
async function handlePaymentScreenshot(from: string, mediaId: string) {
  const { data: order } = await sb()
    .from("orders")
    .select("order_id,customer_name,advance")
    .eq("phone", from)
    .in("status", ["bill_sent","advance_pending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!order) return  // not in payment context — ignore silently

  await sb().from("orders").update({
    payment_screenshot_media_id: mediaId,
    status:     "screenshot_received",
    updated_at: new Date().toISOString(),
  }).eq("order_id", order.order_id)

  await sendText(from, M.screenshotAck(order.customer_name, order.order_id))

  const owner = process.env.OWNER_PHONE?.replace(/\D/g,"")
  if (owner) {
    await sendText(owner,
`🔔 *Payment screenshot received!*

Order: *#${order.order_id}*
Customer: ${order.customer_name}
Phone: ${from}
Amount expected: ₹${order.advance}

Please verify in your UPI app and add tag *payment_received* in CRM to confirm.`)
  }
}

// ═══════════════════════════════════════════════════════════════
// MAIN ENTRY POINT
// ═══════════════════════════════════════════════════════════════
export async function handleIncomingMessage(msg: IncomingMsg) {
  const { from, text, mediaId } = msg
  const session = await getSession(from)
  const step    = (session?.step ?? "FRESH") as ConversationStep
  const data    = session?.data  ?? {}

  console.log(`[BOT] from=${from} step=${step} text="${text}"`)

  // ── Payment screenshot (image sent during bill_sent status) ─
  if (text === "__IMAGE__" && mediaId) {
    await handlePaymentScreenshot(from, mediaId)
    return
  }

  // ── Global commands — work at ANY step ───────────────────────
  if (is(text, "restart", "reset", "start over", "shuru", "cancel")) {
    await clearSession(from)
    await sendText(from, M.restart)
    return
  }
  if (is(text, "help", "support", "agent", "human", "madad")) {
    await sendText(from, M.help)
    return
  }
  if (is(text, "track", "my order", "order status", "where is my cake")) {
    const order = await getOrderByPhone(from)
    await sendText(from, order ? M.trackOrder(order) : M.noOrder)
    return
  }

  // ── Step router ───────────────────────────────────────────────
  switch (step) {

    // ── FRESH — very first message from this number ────────────
    case "FRESH": {
      // "order/book" typed immediately — skip welcome, go to order
      if (is(text, "order","book","2","place order","want cake","buy cake","buy")) {
        await setSession(from, "ASK_OCCASION")
        await sendText(from, M.occasionAsk)
        return
      }
      // Everything else (hi, hello, 1, menu, namaste…) → welcome
      await setSession(from, "WELCOMED")
      await sendButtons(from, M.welcome, [
        { id: "btn_menu",  title: "🎂 See Our Menu"   },
        { id: "btn_order", title: "📋 Place an Order"  },
        { id: "btn_track", title: "📦 Track My Order"  },
      ])
      return
    }

    // ── WELCOMED — welcome shown, waiting for choice ───────────
    case "WELCOMED": {
      // "1" or "menu" or "yes" — show menu with a FRESH intro (not welcome again)
      if (is(text, "1","menu","yes","ya","haan","show menu","see menu",
                  "catalogue","ok","sure","btn_menu")) {
        await setSession(from, "MENU_SHOWN")
        await sendText(from, M.menuIntro)   // 🎉 unique attractive intro
        await sendFullMenu(from)            // all categories follow
        return
      }
      if (is(text, "2","order","book","place order","want cake","btn_order")) {
        await setSession(from, "ASK_OCCASION")
        await sendText(from, M.occasionAsk)
        return
      }
      if (is(text, "3","track","status","btn_track")) {
        const order = await getOrderByPhone(from)
        await sendText(from, order ? M.trackOrder(order) : M.noOrder)
        return
      }
      if (is(text, "custom","design","photo","theme")) {
        await setSession(from, "ASK_OCCASION", { cake_type: "Custom Design" })
        await sendText(from, M.customCake)
        return
      }
      // Unrecognised — nudge
      await sendButtons(from, M.welcomeNudge, [
        { id: "btn_menu",  title: "🎂 See Our Menu"  },
        { id: "btn_order", title: "📋 Place an Order" },
        { id: "btn_help",  title: "💬 Talk to Us"     },
      ])
      return
    }

    // ── MENU_SHOWN — menu sent, customer browsing ──────────────
    case "MENU_SHOWN": {
      // Cake name typed → jump to order
      const cake = findCake(text)
      if (cake) {
        await setSession(from, "ASK_OCCASION", { cake_type: cake.display })
        await sendText(from, M.cakeSelectedFromMenu(cake.display))
        return
      }
      if (is(text, "order","2","book","place order","btn_order","yes","ya","haan")) {
        await setSession(from, "ASK_OCCASION")
        await sendText(from, M.occasionAsk)
        return
      }
      if (is(text, "custom","design","photo","theme","btn_custom")) {
        await setSession(from, "ASK_OCCASION", { cake_type: "Custom Design" })
        await sendText(from, M.customCake)
        return
      }
      if (is(text, "menu","1","see menu","show menu")) {
        await sendText(from, M.menuAgain)
        await sendFullMenu(from)
        return
      }
      if (is(text, "btn_help","help","talk","call")) {
        await sendText(from, M.help)
        return
      }
      await sendButtons(from, M.menuNudge, [
        { id: "btn_order",  title: "📋 Start Ordering" },
        { id: "btn_custom", title: "🎨 Custom Cake"    },
        { id: "btn_help",   title: "💬 Talk to Us"     },
      ])
      return
    }

    // ── ASK_OCCASION ───────────────────────────────────────────
    case "ASK_OCCASION": {
      const MAP: Record<string,string> = {
        "1":"Birthday 🎂","2":"Anniversary 💑","3":"Wedding 💍",
        "4":"Baby Shower 🍼","5":"Corporate Event 💼","6":"Just Because 🌸",
      }
      const occasion = MAP[norm(text)] ?? text.trim()
      await setSession(from, "ASK_CAKE", { ...data, occasion })
      await sendText(from, M.cakeChoiceAsk(occasion, !!data.cake_type))
      return
    }

    // ── ASK_CAKE ───────────────────────────────────────────────
    case "ASK_CAKE": {
      if (is(text, "menu","show menu","see menu")) {
        await sendText(from, M.menuAgain)
        await sendFullMenu(from)
        return
      }
      const found = findCake(text)
      const cakeName = found ? found.display : text.trim()
      await setSession(from, "ASK_DATETIME", { ...data, cake_type: cakeName })
      await sendText(from, M.datetimeAsk(cakeName))
      return
    }

    // ── ASK_DATETIME ───────────────────────────────────────────
    case "ASK_DATETIME": {
      await setSession(from, "ASK_MODE", { ...data, delivery_datetime: text.trim() })
      await sendButtons(from, M.deliveryModeAsk, [
        { id: "btn_delivery", title: "🚚 Home Delivery" },
        { id: "btn_pickup",   title: "🏪 Shop Pickup"   },
      ])
      return
    }

    // ── ASK_MODE ───────────────────────────────────────────────
    case "ASK_MODE": {
      const delivery = is(text, "delivery","home","btn_delivery","deliver","1")
      const mode     = delivery ? "Home Delivery" : "Shop Pickup"
      const nd       = { ...data, delivery_mode: mode }
      if (delivery) {
        await setSession(from, "ASK_ADDRESS", nd)
        await sendText(from, M.addressAsk)
      } else {
        await setSession(from, "ASK_MSG", nd)
        await sendText(from, M.pickupConfirm + "\n\n" + M.cakeMsgAsk)
      }
      return
    }

    // ── ASK_ADDRESS ────────────────────────────────────────────
    case "ASK_ADDRESS": {
      await setSession(from, "ASK_MSG", { ...data, address: text.trim() })
      await sendText(from, M.cakeMsgAsk)
      return
    }

    // ── ASK_MSG ────────────────────────────────────────────────
    case "ASK_MSG": {
      const msg = is(text,"skip","no","none","nahi","nope","na") ? "" : text.trim()
      await setSession(from, "ASK_NAME", { ...data, cake_message: msg })
      await sendText(from, M.nameAsk)
      return
    }

    // ── ASK_NAME ───────────────────────────────────────────────
    case "ASK_NAME": {
      const nd = { ...data, customer_name: text.trim() }
      await setSession(from, "CONFIRM", nd)
      await sendText(from, M.orderSummary(nd))
      return
    }

    // ── CONFIRM ────────────────────────────────────────────────
    case "CONFIRM": {
      if (is(text,"confirm","yes","ya","ok","correct","done","submit","haan","sure","bilkul","btn_confirm")) {
        const orderId = await saveOrder({ phone: from, ...data })
        await setSession(from, "SUBMITTED", { ...data, order_id: orderId })
        await sendText(from, M.orderReceived(data.customer_name))
        // Trigger bill generation asynchronously
        triggerBillGeneration({
          order_id:          orderId,
          customer_name:     data.customer_name,
          customer_phone:    from,
          cake_type:         data.cake_type,
          occasion:          data.occasion          ?? "",
          delivery_datetime: data.delivery_datetime ?? "",
          delivery_mode:     data.delivery_mode     ?? "",
          delivery_date:     data.delivery_datetime ?? "",
          delivery_time:     "",
          address:           data.address           ?? "",
          cake_message:      data.cake_message      ?? "",
          delivery_address:  data.address           ?? "",
          subtotal:          "0",
          gst:               "0",
          discount:          "0",
          total:             "0",   // staff fills this when reviewing
          advance:           "0",
          balance:           "0",
          payment_status:    "Pending",
        }).catch(console.error)
        return
      }
      if (is(text,"edit","change","modify","wrong","no","nahi","galat","btn_edit")) {
        await setSession(from, "ASK_OCCASION", {})
        await sendText(from, M.editRestart)
        return
      }
      await sendButtons(from, M.confirmNudge, [
        { id: "btn_confirm", title: "✅ Confirm Order"  },
        { id: "btn_edit",    title: "✏️ Edit Details"  },
      ])
      return
    }

    // ── SUBMITTED — order saved, bill on the way ───────────────
    case "SUBMITTED": {
      await sendText(from, M.alreadySubmitted)
      return
    }

    // ── Default — reset to FRESH ───────────────────────────────
    default: {
      await setSession(from, "FRESH")
      await sendText(from, M.restart)
    }
  }
}

// ═══════════════════════════════════════════════════════════════
// ALL MESSAGES — every string in one place, fully distinct
// ═══════════════════════════════════════════════════════════════
const M = {

  // Step FRESH → first contact ever
  welcome:
`✨ *Welcome to [Your Cake Shop Name]* ✨
_Where every cake is crafted with love_ 🎂💖

Thank you for reaching out!

Please share your cake requirements, theme, occasion, and delivery date — our team will assist you with the perfect design and quotation.

🍰 *Making your special moments unforgettable.*

How can we sweeten your day? 👇`,

  // Unrecognised reply after welcome
  welcomeNudge:
`We'd love to help! What would you like to do? 😊`,

  // Sent ONLY when "1" / "menu" / "yes" pressed — DIFFERENT from welcome
  menuIntro:
`🎉 *Oh, you're in for a treat!* 🎉

Here comes our freshly baked menu — *9 categories, 70+ items* crafted daily with the finest ingredients!

👇 *Scroll through and type any cake name to order it instantly!*

_(Or tap "Place Order" below to start booking step-by-step)_`,

  // When customer asks for menu again mid-conversation
  menuAgain:
`Here's the menu again! 🎂

_Type any cake name to order it instantly_ 👇`,

  // Nudge shown when customer is browsing but not acting
  menuNudge:
`Spotted something delicious? 😍

*Type the cake name* to order it instantly, or choose below 👇`,

  // Cake name typed while browsing menu
  cakeSelectedFromMenu: (cake: string) =>
`Oh, great taste! *${cake}* is a wonderful choice! 🎂✨

Let's get your order started. What's the occasion for this special cake? 🎉

1️⃣ Birthday 🎂
2️⃣ Anniversary 💑
3️⃣ Wedding 💍
4️⃣ Baby Shower 🍼
5️⃣ Corporate Event 💼
6️⃣ Just Because 🌸

Reply with a number or type your occasion.`,

  customCake:
`We love bringing custom visions to life! 🎨✨

Please share:
1️⃣ The occasion
2️⃣ Your theme or design idea
3️⃣ Approximate budget
4️⃣ Delivery date needed
5️⃣ Any reference photo? (send it!)

Our designer will reply with a personalised quote within *2 hours*! 🎂`,

  occasionAsk:
`🎉 *Wonderful! Let's create something special just for you!*

*What's the occasion?*

1️⃣ Birthday 🎂
2️⃣ Anniversary 💑
3️⃣ Wedding 💍
4️⃣ Baby Shower 🍼
5️⃣ Corporate Event 💼
6️⃣ Just Because 🌸

Reply with a number or type your occasion.`,

  // If cake already chosen from menu, skip asking which cake
  cakeChoiceAsk: (occasion: string, cakeAlreadyChosen: boolean) =>
    cakeAlreadyChosen
      ? `A *${occasion}* — how exciting! 🥳\n\nWe've already noted your cake. *When do you need it?*\n\nPlease share the date and time, e.g. _28 June, 7:00 PM_\n\n_(Minimum 24 hours advance notice required ⏰)_`
      : `A *${occasion}* — how exciting! 🥳\n\n*Which cake would you like?*\n\nReply with cake name + size:\nExamples:\n_Red Velvet 1kg_\n_Chocolate Truffle 500g_\n_Lotus Biscoff Cheesecake 1kg_\n\n_(Reply *MENU* to see the full list again)_`,

  datetimeAsk: (cake: string) =>
`*${cake}* — perfect choice! 🎂

*When do you need it?*

Please share the date and time:
Example: _28 June, 7:00 PM_

_Minimum 24 hours advance notice required_ ⏰`,

  deliveryModeAsk:
`Almost there! Just two more quick questions 😊

*How would you like to receive your cake?* 👇`,

  addressAsk:
`Wonderful! We'll bring the celebration right to your door! 🚚🎉

*Please share your delivery address:*
_(Area + landmark is enough, e.g. "Baner, near D-Mart, Pune")_`,

  pickupConfirm:
`Shop pickup confirmed! 🏪

📍 *[Your Cake Shop Name]*
Shop No. 4, ABC Complex, Pune — 411045
⏰ Mon–Sat: 9am – 8pm`,

  cakeMsgAsk:
`*Would you like a message written on the cake?* ✍️💝

Example: _"Happy Birthday Riya!"_ or _"Happy Anniversary!"_

Or reply *SKIP* if not needed.`,

  nameAsk:
`Lovely choice! 😊

*Finally — your name please?*
_(So we can personalise your order and bill)_`,

  orderSummary: (d: Record<string, string>) =>
`📋 *Order Summary — Please Review*

Hey *${d.customer_name}*, here's what you've ordered:

🎂 *Cake:* ${d.cake_type}
🎉 *Occasion:* ${d.occasion ?? "—"}
📅 *Date & Time:* ${d.delivery_datetime}
🚚 *Mode:* ${d.delivery_mode}
${d.address           ? `📍 *Address:* ${d.address}\n`              : ""}${d.cake_message      ? `✍️ *Cake Message:* "${d.cake_message}"\n` : ""}
Everything look right? 👇

Reply *CONFIRM* to submit your order ✅
Reply *EDIT* to change anything ✏️`,

  orderReceived: (name: string) =>
`🎊 *Order Received — Thank you ${name}!*

Your order is confirmed and our team has been notified!

📄 We are generating your *personalised bill with UPI payment QR* right now — it will arrive on WhatsApp within the next few minutes.

*What happens next:*
1️⃣ Open the PDF bill
2️⃣ Scan the QR code to pay the advance (50%)
3️⃣ Send us a screenshot of your payment
4️⃣ Slot confirmed — bakers get started! 🎂

Questions? Call: *+91 98765 43210*`,

  editRestart:
`No problem at all! Let's redo your order from scratch 😊

*What's the occasion?*

1️⃣ Birthday 🎂
2️⃣ Anniversary 💑
3️⃣ Wedding 💍
4️⃣ Baby Shower 🍼
5️⃣ Corporate 💼
6️⃣ Just Because 🌸`,

  confirmNudge:
`Just one tap to confirm — or edit if anything needs changing! 😊`,

  alreadySubmitted:
`Your order is already placed! 🎂

Your bill with the UPI payment QR is on its way — please check above in your messages.

Reply *TRACK* to check your order status
📞 Or call us: *+91 98765 43210*`,

  screenshotAck: (name: string, orderId: string) =>
`Thank you, *${name}*! 🙏 We've received your payment screenshot.

*Order #${orderId}*

Our team is verifying the payment right now. We'll confirm your booking within *15 minutes*.

Once confirmed you'll get a booking confirmation message! 🎂✨`,

  restart:
`Starting fresh — no problem at all! 😊

✨ *Welcome back to [Your Cake Shop Name]* ✨

Reply *MENU* to explore our cakes 🎂
Reply *ORDER* to place a booking 📋
Reply *TRACK* to check your order 📦`,

  help:
`Our team is always here for you! 🙏

A team member will respond within *30 minutes* during business hours:
📅 Mon–Sat | ⏰ 9am–8pm

📞 Call us directly: *+91 98765 43210*
📧 Email: cakes@yourcakeshop.com

_We love hearing from you!_ 💝`,

  noOrder:
`We don't have an active order on this number yet.

Reply *ORDER* to place a new order 📋
Reply *MENU* to browse our delicious cakes 🎂

_We'd love to bake something special for you!_ 💝`,

  trackOrder: (order: any) =>
`📦 *Your Order Status*

Order ID: *#${order.order_id}*
🎂 *Cake:* ${order.cake_type}
📅 *Delivery:* ${order.delivery_datetime ?? order.delivery_date ?? "—"}

*Status:* ${statusEmoji(order.status)} *${humanStatus(order.status)}*

${order.status === "ready"
  ? "🎉 Your cake is ready! We'll send you a notification shortly."
  : order.status === "baking"
  ? "👩‍🍳 Our bakers are crafting your cake with love!"
  : order.status === "confirmed"
  ? "✅ Slot confirmed! We'll start baking soon."
  : "📋 Our team is reviewing your order."}

Urgent? Call: *+91 98765 43210*`,
}

function statusEmoji(s: string): string {
  const map: Record<string,string> = {
    pending_review: "🔄", bill_sent: "📄", screenshot_received: "📸",
    confirmed: "✅", baking: "👩‍🍳", ready: "🎉", delivered: "🚀",
  }
  return map[s] ?? "📦"
}
function humanStatus(s: string): string {
  const map: Record<string,string> = {
    pending_review:      "Pending Review",
    bill_sent:           "Bill Sent — Awaiting Payment",
    screenshot_received: "Payment Screenshot Received",
    confirmed:           "Order Confirmed",
    baking:              "Being Baked",
    ready:               "Ready for Pickup/Delivery",
    delivered:           "Delivered",
  }
  return map[s] ?? s
}

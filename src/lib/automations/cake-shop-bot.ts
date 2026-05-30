/**
 * Cake Shop Bot v5 — stateful WhatsApp ordering flow.
 * Ported from cake-shop-v5-FINAL into the wacrm automation engine.
 *
 * Required Supabase tables (run once in SQL editor):
 *
 * create table if not exists cake_shop_sessions (
 *   id          uuid primary key default gen_random_uuid(),
 *   user_id     text not null,
 *   contact_id  text not null,
 *   step        text not null default 'FRESH',
 *   data        jsonb not null default '{}',
 *   updated_at  timestamptz default now(),
 *   unique (user_id, contact_id)
 * );
 *
 * create table if not exists cake_shop_orders (
 *   id                uuid primary key default gen_random_uuid(),
 *   user_id           text not null,
 *   contact_id        text not null,
 *   order_id          text unique not null,
 *   occasion          text,
 *   cake_type         text,
 *   delivery_datetime text,
 *   delivery_mode     text,
 *   address           text,
 *   cake_message      text,
 *   customer_name     text,
 *   status            text not null default 'pending_review',
 *   payment_status    text not null default 'unpaid',
 *   bill_url          text,
 *   created_at        timestamptz default now(),
 *   updated_at        timestamptz default now()
 * );
 */

import { supabaseAdmin } from './admin-client'
import { sendTextViaWhatsApp, sendButtonsViaWhatsApp } from './meta-send'
import { sendFullMenu } from '@/lib/cake-shop/menu-whatsapp'
import { findCake } from '@/lib/cake-shop/menu-data'

export interface CakeShopBotConfig {
  shop_name?: string
  shop_address?: string
  shop_phone?: string
}

type ConversationStep =
  | 'FRESH'
  | 'WELCOMED'
  | 'MENU_SHOWN'
  | 'ASK_OCCASION'
  | 'ASK_CAKE'
  | 'ASK_DATETIME'
  | 'ASK_MODE'
  | 'ASK_ADDRESS'
  | 'ASK_MSG'
  | 'ASK_NAME'
  | 'CONFIRM'
  | 'SUBMITTED'

interface SessionData {
  occasion?: string
  cake_type?: string
  delivery_datetime?: string
  delivery_mode?: string
  address?: string
  cake_message?: string
  customer_name?: string
  order_id?: string
  [key: string]: string | undefined
}

// ── Helpers ───────────────────────────────────────────────────

function norm(t: string) {
  return t.toLowerCase().trim().replace(/[.,!?]/g, '')
}
function is(text: string, ...kw: string[]): boolean {
  const t = norm(text)
  return kw.some((k) => t === k || t.includes(k))
}

// ── Session helpers ───────────────────────────────────────────

async function getSession(userId: string, contactId: string) {
  const { data } = await supabaseAdmin()
    .from('cake_shop_sessions')
    .select('step, data')
    .eq('user_id', userId)
    .eq('contact_id', contactId)
    .maybeSingle()
  return data ?? null
}

async function setSession(
  userId: string,
  contactId: string,
  step: ConversationStep,
  data: SessionData = {},
) {
  await supabaseAdmin()
    .from('cake_shop_sessions')
    .upsert(
      { user_id: userId, contact_id: contactId, step, data, updated_at: new Date().toISOString() },
      { onConflict: 'user_id,contact_id' },
    )
}

async function clearSession(userId: string, contactId: string) {
  await supabaseAdmin()
    .from('cake_shop_sessions')
    .delete()
    .eq('user_id', userId)
    .eq('contact_id', contactId)
}

// ── Order helpers ─────────────────────────────────────────────

async function saveOrder(userId: string, contactId: string, data: SessionData): Promise<string> {
  const d = new Date()
  const datePart = d.toISOString().slice(0, 10).replace(/-/g, '')
  const { count } = await supabaseAdmin()
    .from('cake_shop_orders')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', d.toISOString().slice(0, 10))
  const seq = String((count ?? 0) + 1).padStart(4, '0')
  const orderId = `CS-${datePart}-${seq}`

  await supabaseAdmin().from('cake_shop_orders').insert({
    user_id:           userId,
    contact_id:        contactId,
    order_id:          orderId,
    occasion:          data.occasion          ?? null,
    cake_type:         data.cake_type         ?? null,
    delivery_datetime: data.delivery_datetime ?? null,
    delivery_mode:     data.delivery_mode     ?? null,
    address:           data.address           ?? null,
    cake_message:      data.cake_message      ?? null,
    customer_name:     data.customer_name     ?? null,
    status:            'pending_review',
    payment_status:    'unpaid',
    updated_at:        new Date().toISOString(),
  })
  return orderId
}

async function getOrderByContact(userId: string, contactId: string) {
  const { data } = await supabaseAdmin()
    .from('cake_shop_orders')
    .select('order_id,cake_type,delivery_datetime,status')
    .eq('user_id', userId)
    .eq('contact_id', contactId)
    .not('status', 'eq', 'delivered')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data
}

// ── CRM upsert ────────────────────────────────────────────────

async function upsertCrmContact(userId: string, contactId: string, name?: string) {
  const phone = contactId.startsWith('+') ? contactId : '+' + contactId
  const { data: existing } = await supabaseAdmin()
    .from('contacts')
    .select('id, name')
    .eq('user_id', userId)
    .eq('phone', phone)
    .maybeSingle()

  if (existing) {
    if (name && !existing.name) {
      await supabaseAdmin()
        .from('contacts')
        .update({ name, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
    }
  } else {
    await supabaseAdmin()
      .from('contacts')
      .insert({ user_id: userId, phone, name: name ?? null })
  }
}

// ── Bill trigger ──────────────────────────────────────────────

function buildItemsFromCakeType(cakeType: string, deliveryMode: string): Array<{ name: string; sub: string; qty: number; amount: string }> {
  const items: Array<{ name: string; sub: string; qty: number; amount: string }> = []

  // Try to find the cake in the menu for pricing
  const found = MENU_SECTIONS.flatMap(s => s.items).find(
    item => item.name.toLowerCase() === cakeType.toLowerCase()
  )

  if (found) {
    const price = found.p1k ?? found.from ?? found.unitPrice ?? 0
    items.push({ name: found.name, sub: '1kg', qty: 1, amount: `Rs. ${price.toLocaleString('en-IN')}` })
  } else {
    items.push({ name: cakeType, sub: '', qty: 1, amount: 'Rs. 0' })
  }

  if (deliveryMode && deliveryMode.toLowerCase().includes('delivery')) {
    items.push({ name: 'Home Delivery charge', sub: '', qty: 1, amount: 'Rs. 100' })
  }

  return items
}

async function triggerBillGeneration(
  userId: string,
  contactId: string,
  orderFields: Record<string, string>,
) {
  const base   = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const secret = process.env.INTERNAL_API_SECRET!

  // Look up the real phone number from the contacts table
  const { data: contact } = await supabaseAdmin()
    .from('contacts')
    .select('phone')
    .eq('id', contactId)
    .eq('user_id', userId)
    .maybeSingle()

  const phone = contact?.phone ?? contactId

  // Build items array from cake_type
  const items = buildItemsFromCakeType(
    orderFields.cake_type ?? '',
    orderFields.delivery_mode ?? '',
  )

  // Compute basic totals from items
  const subtotalNum = items.reduce((sum, item) => {
    const match = item.amount.match(/[\d,]+/)
    return sum + (match ? parseInt(match[0].replace(/,/g, ''), 10) : 0)
  }, 0)
  const gstNum      = Math.round(subtotalNum * 0.05)
  const totalNum    = subtotalNum + gstNum
  const advanceNum  = Math.round(totalNum * 0.5)
  const balanceNum  = totalNum - advanceNum

  const payload = {
    ...orderFields,
    customer_phone: phone,
    delivery_date:  orderFields.delivery_datetime ?? '',
    items,
    subtotal:       String(subtotalNum),
    gst:            String(gstNum),
    total:          String(totalNum),
    advance:        String(advanceNum),
    balance:        String(balanceNum),
  }

  try {
    await fetch(`${base}/api/generate-bill`, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secret}` },
      body:    JSON.stringify(payload),
    })
  } catch (e) {
    console.error('[cake-shop-bot] bill trigger error:', e)
  }
}

// ── Messages ──────────────────────────────────────────────────

function buildMessages(shopName: string, shopAddress: string, shopPhone: string) {
  return {
    welcome:
      `✨ *Welcome to ${shopName}* ✨\n_Where every cake is crafted with love_ 🎂💖\n\n` +
      `Thank you for reaching out!\n\nHow can we sweeten your day? 👇`,

    welcomeNudge: `We'd love to help! What would you like to do? 😊`,

    menuIntro:
      `🎉 *Oh, you're in for a treat!* 🎉\n\n` +
      `Here comes our freshly baked menu — crafted daily with the finest ingredients!\n\n` +
      `👇 *Scroll through and type any cake name to order it instantly!*`,

    menuAgain: `Here's the menu again! 🎂\n\n_Type any cake name to order it instantly_ 👇`,

    menuNudge: `Spotted something delicious? 😍\n\n*Type the cake name* to order it instantly, or choose below 👇`,

    cakeSelectedFromMenu: (cake: string) =>
      `Oh, great taste! *${cake}* is a wonderful choice! 🎂✨\n\n` +
      `Let's get your order started. What's the occasion for this special cake? 🎉\n\n` +
      `1️⃣ Birthday 🎂\n2️⃣ Anniversary 💑\n3️⃣ Wedding 💍\n` +
      `4️⃣ Baby Shower 🍼\n5️⃣ Corporate Event 💼\n6️⃣ Just Because 🌸\n\n` +
      `Reply with a number or type your occasion.`,

    occasionAsk:
      `🎉 *Wonderful! Let's create something special just for you!*\n\n` +
      `*What's the occasion?*\n\n` +
      `1️⃣ Birthday 🎂\n2️⃣ Anniversary 💑\n3️⃣ Wedding 💍\n` +
      `4️⃣ Baby Shower 🍼\n5️⃣ Corporate Event 💼\n6️⃣ Just Because 🌸\n\n` +
      `Reply with a number or type your occasion.`,

    cakeChoiceAsk: (occasion: string, cakeAlreadyChosen: boolean) =>
      cakeAlreadyChosen
        ? `A *${occasion}* — how exciting! 🥳\n\nWe've already noted your cake. *When do you need it?*\n\n` +
          `Please share the date and time, e.g. _28 June, 7:00 PM_\n\n_(Minimum 24 hours advance notice required ⏰)_`
        : `A *${occasion}* — how exciting! 🥳\n\n*Which cake would you like?*\n\n` +
          `Reply with cake name + size:\nExamples:\n_Red Velvet 1kg_\n_Chocolate Truffle 500g_\n\n` +
          `_(Reply *MENU* to see the full list again)_`,

    datetimeAsk: (cake: string) =>
      `*${cake}* — perfect choice! 🎂\n\n*When do you need it?*\n\n` +
      `Please share the date and time:\nExample: _28 June, 7:00 PM_\n\n` +
      `_Minimum 24 hours advance notice required_ ⏰`,

    deliveryModeAsk: `Almost there! Just two more quick questions 😊\n\n*How would you like to receive your cake?* 👇`,

    addressAsk:
      `Wonderful! We'll bring the celebration right to your door! 🚚🎉\n\n` +
      `*Please share your delivery address:*\n_(Area + landmark is enough)_`,

    pickupConfirm:
      `Shop pickup confirmed! 🏪\n\n📍 *${shopName}*\n${shopAddress}\n⏰ Mon–Sat: 9am – 8pm`,

    cakeMsgAsk:
      `*Would you like a message written on the cake?* ✍️💝\n\n` +
      `Example: _"Happy Birthday Riya!"_\n\nOr reply *SKIP* if not needed.`,

    nameAsk: `Lovely choice! 😊\n\n*Finally — your name please?*\n_(So we can personalise your order and bill)_`,

    orderSummary: (d: SessionData) =>
      `📋 *Order Summary — Please Review*\n\nHey *${d.customer_name ?? 'there'}*, here's what you've ordered:\n\n` +
      `🎂 *Cake:* ${d.cake_type ?? '—'}\n` +
      `🎉 *Occasion:* ${d.occasion ?? '—'}\n` +
      `📅 *Date & Time:* ${d.delivery_datetime ?? '—'}\n` +
      `🚚 *Mode:* ${d.delivery_mode ?? '—'}\n` +
      (d.address      ? `📍 *Address:* ${d.address}\n`              : '') +
      (d.cake_message ? `✍️ *Cake Message:* "${d.cake_message}"\n` : '') +
      `\nEverything look right? 👇\n\nReply *CONFIRM* to submit ✅\nReply *EDIT* to change anything ✏️`,

    orderReceived: (name: string, orderId: string) =>
      `🎊 *Order Received — Thank you ${name}!*\n\nOrder ID: *#${orderId}*\n\n` +
      `Our team has been notified! Your personalised bill with UPI payment QR will arrive shortly.\n\n` +
      `Questions? Call: *${shopPhone}*`,

    editRestart:
      `No problem at all! Let's redo your order from scratch 😊\n\n*What's the occasion?*\n\n` +
      `1️⃣ Birthday 🎂\n2️⃣ Anniversary 💑\n3️⃣ Wedding 💍\n` +
      `4️⃣ Baby Shower 🍼\n5️⃣ Corporate 💼\n6️⃣ Just Because 🌸`,

    confirmNudge: `Just one tap to confirm — or edit if anything needs changing! 😊`,

    alreadySubmitted: (phone: string) =>
      `Your order is already placed! 🎂\n\nYour bill with the UPI payment QR is on its way.\n\n` +
      `Reply *TRACK* to check your order status\n📞 Or call us: *${phone}*`,

    restart: (name: string) =>
      `Starting fresh — no problem at all! 😊\n\n✨ *Welcome back to ${name}* ✨\n\n` +
      `Reply *MENU* to explore our cakes 🎂\nReply *ORDER* to place a booking 📋\nReply *TRACK* to check your order 📦`,

    help: (phone: string) =>
      `Our team is always here for you! 🙏\n\nA team member will respond within *30 minutes* during business hours:\n` +
      `📅 Mon–Sat | ⏰ 9am–8pm\n\n📞 Call us directly: *${phone}*`,

    noOrder: `We don't have an active order on this number yet.\n\nReply *ORDER* to place a new order 📋\nReply *MENU* to browse our cakes 🎂`,

    trackOrder: (order: { order_id: string; cake_type: string; delivery_datetime?: string; status: string }) => {
      const statusMap: Record<string, string> = {
        pending_review:      '🔄 Pending Review',
        bill_sent:           '📄 Bill Sent — Awaiting Payment',
        screenshot_received: '📸 Payment Screenshot Received',
        confirmed:           '✅ Order Confirmed',
        baking:              '👩‍🍳 Being Baked',
        ready:               '🎉 Ready for Pickup/Delivery',
        delivered:           '🚀 Delivered',
      }
      return (
        `📦 *Your Order Status*\n\nOrder ID: *#${order.order_id}*\n` +
        `🎂 *Cake:* ${order.cake_type}\n` +
        `📅 *Delivery:* ${order.delivery_datetime ?? '—'}\n\n` +
        `*Status:* ${statusMap[order.status] ?? order.status}`
      )
    },
  }
}

// ── Public entry point ────────────────────────────────────────

export async function runCakeShopBot(args: {
  userId: string
  contactId: string
  conversationId: string
  messageText: string
  config: CakeShopBotConfig
}): Promise<void> {
  const { userId, contactId, conversationId, messageText, config } = args
  const shopName    = config.shop_name    ?? 'Our Cake Shop'
  const shopAddress = config.shop_address ?? 'Shop No. 4, ABC Complex'
  const shopPhone   = config.shop_phone   ?? '+91 98765 43210'

  const M = buildMessages(shopName, shopAddress, shopPhone)

  const session = await getSession(userId, contactId)
  const step    = (session?.step ?? 'FRESH') as ConversationStep
  const data    = (session?.data ?? {}) as SessionData

  const sendCtx = { userId, contactId, conversationId }
  const send    = (text: string) => sendTextViaWhatsApp({ ...sendCtx, text })
  const buttons = (body: string, btns: { id: string; title: string }[]) =>
    sendButtonsViaWhatsApp({ ...sendCtx, body, buttons: btns })

  // ── Global commands ───────────────────────────────────────
  if (is(messageText, 'restart', 'reset', 'start over', 'cancel')) {
    await clearSession(userId, contactId)
    await send(M.restart(shopName))
    return
  }
  if (is(messageText, 'help', 'support', 'agent', 'human')) {
    await send(M.help(shopPhone))
    return
  }
  if (is(messageText, 'track', 'my order', 'order status')) {
    const order = await getOrderByContact(userId, contactId)
    await send(order ? M.trackOrder(order) : M.noOrder)
    return
  }

  // ── Step router ───────────────────────────────────────────
  switch (step) {

    case 'FRESH': {
      if (is(messageText, 'order', 'book', '2', 'place order', 'want cake', 'buy')) {
        await setSession(userId, contactId, 'ASK_OCCASION')
        await send(M.occasionAsk)
        return
      }
      await setSession(userId, contactId, 'WELCOMED')
      await buttons(M.welcome, [
        { id: 'btn_menu',  title: '🎂 See Our Menu'  },
        { id: 'btn_order', title: '📋 Place an Order' },
        { id: 'btn_track', title: '📦 Track My Order' },
      ])
      return
    }

    case 'WELCOMED': {
      if (is(messageText, '1', 'menu', 'yes', 'ya', 'haan', 'show menu', 'see menu',
                          'catalogue', 'ok', 'sure', 'btn_menu')) {
        await setSession(userId, contactId, 'MENU_SHOWN')
        await send(M.menuIntro)
        await sendFullMenu(sendCtx)
        return
      }
      if (is(messageText, '2', 'order', 'book', 'place order', 'want cake', 'btn_order')) {
        await setSession(userId, contactId, 'ASK_OCCASION')
        await send(M.occasionAsk)
        return
      }
      if (is(messageText, '3', 'track', 'status', 'btn_track')) {
        const order = await getOrderByContact(userId, contactId)
        await send(order ? M.trackOrder(order) : M.noOrder)
        return
      }
      await buttons(M.welcomeNudge, [
        { id: 'btn_menu',  title: '🎂 See Our Menu'  },
        { id: 'btn_order', title: '📋 Place an Order' },
        { id: 'btn_help',  title: '💬 Talk to Us'     },
      ])
      return
    }

    case 'MENU_SHOWN': {
      const cake = findCake(messageText)
      if (cake) {
        await setSession(userId, contactId, 'ASK_OCCASION', { cake_type: cake.display })
        await send(M.cakeSelectedFromMenu(cake.display))
        return
      }
      if (is(messageText, 'order', '2', 'book', 'place order', 'btn_order', 'yes', 'ya')) {
        await setSession(userId, contactId, 'ASK_OCCASION')
        await send(M.occasionAsk)
        return
      }
      if (is(messageText, 'menu', '1', 'see menu', 'show menu')) {
        await send(M.menuAgain)
        await sendFullMenu(sendCtx)
        return
      }
      if (is(messageText, 'btn_help', 'help', 'talk')) {
        await send(M.help(shopPhone))
        return
      }
      await buttons(M.menuNudge, [
        { id: 'btn_order', title: '📋 Start Ordering' },
        { id: 'btn_help',  title: '💬 Talk to Us'     },
      ])
      return
    }

    case 'ASK_OCCASION': {
      const MAP: Record<string, string> = {
        '1': 'Birthday 🎂', '2': 'Anniversary 💑', '3': 'Wedding 💍',
        '4': 'Baby Shower 🍼', '5': 'Corporate Event 💼', '6': 'Just Because 🌸',
      }
      const occasion = MAP[norm(messageText)] ?? messageText.trim()
      await setSession(userId, contactId, 'ASK_CAKE', { ...data, occasion })
      await send(M.cakeChoiceAsk(occasion, !!data.cake_type))
      return
    }

    case 'ASK_CAKE': {
      if (is(messageText, 'menu', 'show menu', 'see menu')) {
        await send(M.menuAgain)
        await sendFullMenu(sendCtx)
        return
      }
      const found = findCake(messageText)
      const cakeName = found ? found.display : messageText.trim()
      await setSession(userId, contactId, 'ASK_DATETIME', { ...data, cake_type: cakeName })
      await send(M.datetimeAsk(cakeName))
      return
    }

    case 'ASK_DATETIME': {
      await setSession(userId, contactId, 'ASK_MODE', { ...data, delivery_datetime: messageText.trim() })
      await buttons(M.deliveryModeAsk, [
        { id: 'btn_delivery', title: '🚚 Home Delivery' },
        { id: 'btn_pickup',   title: '🏪 Shop Pickup'   },
      ])
      return
    }

    case 'ASK_MODE': {
      const isDelivery = is(messageText, 'delivery', 'home', 'btn_delivery', 'deliver', '1')
      const mode = isDelivery ? 'Home Delivery' : 'Shop Pickup'
      const nd = { ...data, delivery_mode: mode }
      if (isDelivery) {
        await setSession(userId, contactId, 'ASK_ADDRESS', nd)
        await send(M.addressAsk)
      } else {
        await setSession(userId, contactId, 'ASK_MSG', nd)
        await send(M.pickupConfirm + '\n\n' + M.cakeMsgAsk)
      }
      return
    }

    case 'ASK_ADDRESS': {
      await setSession(userId, contactId, 'ASK_MSG', { ...data, address: messageText.trim() })
      await send(M.cakeMsgAsk)
      return
    }

    case 'ASK_MSG': {
      const msg = is(messageText, 'skip', 'no', 'none', 'nahi', 'nope', 'na') ? '' : messageText.trim()
      await setSession(userId, contactId, 'ASK_NAME', { ...data, cake_message: msg })
      await send(M.nameAsk)
      return
    }

    case 'ASK_NAME': {
      const nd = { ...data, customer_name: messageText.trim() }
      await setSession(userId, contactId, 'CONFIRM', nd)
      await upsertCrmContact(userId, contactId, messageText.trim())
      await send(M.orderSummary(nd))
      return
    }

    case 'CONFIRM': {
      if (is(messageText, 'confirm', 'yes', 'ya', 'ok', 'correct', 'done', 'submit', 'haan', 'sure', 'bilkul', 'btn_confirm')) {
        const orderId = await saveOrder(userId, contactId, data)
        await setSession(userId, contactId, 'SUBMITTED', { ...data, order_id: orderId })
        await upsertCrmContact(userId, contactId, data.customer_name)
        await send(M.orderReceived(data.customer_name ?? 'there', orderId))
        // fire-and-forget bill generation
        triggerBillGeneration(userId, contactId, {
          order_id:          orderId,
          customer_name:     data.customer_name     ?? '',
          cake_type:         data.cake_type         ?? '',
          occasion:          data.occasion          ?? '',
          delivery_datetime: data.delivery_datetime ?? '',
          delivery_mode:     data.delivery_mode     ?? '',
          delivery_time:     '',
          address:           data.address           ?? '',
          delivery_address:  data.address           ?? '',
          cake_message:      data.cake_message      ?? '',
          subtotal:          '0',
          gst:               '0',
          discount:          '0',
          total:             '0',
          advance:           '0',
          balance:           '0',
          payment_status:    'Pending',
        }).catch(console.error)
        return
      }
      if (is(messageText, 'edit', 'change', 'modify', 'wrong', 'no', 'nahi', 'galat', 'btn_edit')) {
        await setSession(userId, contactId, 'ASK_OCCASION', {})
        await send(M.editRestart)
        return
      }
      await buttons(M.confirmNudge, [
        { id: 'btn_confirm', title: '✅ Confirm Order' },
        { id: 'btn_edit',    title: '✏️ Edit Details'  },
      ])
      return
    }

    case 'SUBMITTED': {
      await send(M.alreadySubmitted(shopPhone))
      return
    }

    default: {
      await setSession(userId, contactId, 'FRESH')
      await send(M.restart(shopName))
    }
  }
}

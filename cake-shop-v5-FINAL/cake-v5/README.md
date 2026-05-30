# Amit Bakery — WhatsApp Automation Bot v5

Complete WhatsApp ordering bot for a cake shop using Meta Cloud API + Next.js + Supabase + Python PDF generator.

---

## What's fixed in v5

- ✅ Welcome message shows **once** — typing `1` or `menu` after it sends a **different** attractive menu intro
- ✅ `sendButtons` called with correct 3-argument signature throughout
- ✅ Session step names are clear uppercase strings: `FRESH → WELCOMED → MENU_SHOWN → ASK_OCCASION ...`
- ✅ `handlePaymentScreenshot` is inline in flow-engine (no missing import)
- ✅ Interactive button replies (button taps) parsed correctly in webhook
- ✅ All messages are unique, warm, attractive — zero repeated text
- ✅ Razorpay removed — payment is UPI QR in PDF + customer sends screenshot
- ✅ `maybeSingle()` used instead of `single()` to avoid Supabase throwing on 0 rows
- ✅ Bill generation fails gracefully — owner gets a WhatsApp alert to generate manually

---

## File structure

```
lib/
  flow-engine.ts          ← Main conversation brain (MOST IMPORTANT)
  session.ts              ← Supabase session store
  sender.ts               ← All WA message functions
  menu-whatsapp.ts        ← Sends menu categories as WA messages
  menu-data.ts            ← All menu items, prices, badges
  bill-generator.ts       ← Triggers PDF generation API
  screenshot-handler.ts   ← Handles payment screenshot from customer
  generate_qr.py          ← Generates UPI QR code image
  generate_bill_with_qr.py ← Generates full PDF bill with QR embedded

api/
  webhook.ts              ← Meta Cloud API webhook (GET verify + POST receive)
  generate-bill.ts        ← Internal API: generates PDF + sends to customer

supabase-setup.sql        ← Run once in Supabase SQL Editor
.env.example              ← All env vars needed
```

---

## Setup steps

### 1. Copy files into your Next.js project

```
lib/  → src/lib/   (or app/lib/)
api/webhook.ts      → app/api/webhook/route.ts
api/generate-bill.ts → app/api/generate-bill/route.ts
```

### 2. Install Python dependencies

```bash
pip install reportlab pillow qrcode[pil]
```

### 3. Create .env.local from .env.example

Fill in all values. The critical ones:
- `WHATSAPP_VERIFY_TOKEN` — any secret string you choose
- `WHATSAPP_ACCESS_TOKEN` — from Meta Developer Portal (System User permanent token)
- `WHATSAPP_PHONE_NUMBER_ID` — from API Setup page
- `SUPABASE_SERVICE_ROLE_KEY` — from Supabase Dashboard > Settings > API
- `INTERNAL_API_SECRET` — any random 32-char string
- `OWNER_PHONE` — shop owner's WhatsApp number (gets order alerts)
- `UPI_ID` — shop's GPay/PhonePe UPI ID (e.g. `amitbakery@upi`)

### 4. Run Supabase SQL

Open Supabase Dashboard → SQL Editor → New Query → paste `supabase-setup.sql` → Run

### 5. Test locally with ngrok

```bash
npm run dev           # starts Next.js on port 3000
ngrok http 3000       # exposes it publicly
```

Copy the `https://xxxx.ngrok.io` URL.

### 6. Register webhook in Meta Developer Portal

- Go to your app → WhatsApp → Configuration → Edit webhook
- Callback URL: `https://xxxx.ngrok.io/api/webhook`
- Verify token: same as your `WHATSAPP_VERIFY_TOKEN`
- Click "Verify and save"
- Subscribe to field: **messages**

### 7. Test

Send "Hi" to your WhatsApp business number → you should get the welcome message!

---

## Conversation flow

```
Customer: Hi
Bot: ✨ Welcome to [Shop Name] ✨ ... (buttons: See Menu / Place Order / Track)

Customer: 1 (or taps "See Menu")
Bot: 🎉 Oh, you're in for a treat! (menu intro — DIFFERENT from welcome)
Bot: [Cream Cakes category]
Bot: [Designer Cakes category]
Bot: ... all 9 categories ...
Bot: Ready to order? (buttons)

Customer: Red Velvet  ← types cake name
Bot: Great choice! What's the occasion?
Bot: [occasion options 1-6]

Customer: 1
Bot: A Birthday 🎂 — how exciting! When do you need it?

Customer: 28 June 7pm
Bot: Delivery or Pickup? (buttons)

Customer: Delivery
Bot: Please share your delivery address

Customer: Baner near D-Mart
Bot: Message on cake? (or SKIP)

Customer: Happy Birthday Riya!
Bot: Your name please?

Customer: Rahul
Bot: 📋 Order Summary — [full summary] CONFIRM or EDIT?

Customer: CONFIRM
Bot: 🎊 Order received! Bill coming shortly...
Bot: [PDF with UPI QR code arrives]
Bot: 📄 Your bill is ready! Scan QR → Pay → Send screenshot

Customer: [sends payment screenshot]
Bot: ✅ Screenshot received! Verifying in 15 mins...
```

---

## Staff workflow (4 manual actions run everything)

| Action | How | What it triggers |
|--------|-----|-----------------|
| Review order details | Read in CRM inbox | — |
| Verify payment screenshot | Check UPI app | Add tag `payment_received` → auto confirmation |
| Cake ready | Add tag `order_ready` in CRM | W5 auto-sends ready notification |
| Delivered/collected | Add tag `order_collected` | Conversation closes, feedback queued |

---

## Customisation

Replace `[Your Cake Shop Name]` in `flow-engine.ts` → search for `[Your Cake Shop` and replace.

Replace `amitbakery@upi` in `generate_qr.py` with your actual UPI ID.

Replace shop address/phone in `flow-engine.ts` and `generate_bill_with_qr.py`.

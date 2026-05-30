"""
Amit Bakery — PDF Bill with embedded UPI QR code.
Only order values change. Layout/branding is fixed.
"""
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table,
    TableStyle, HRFlowable, Image as RLImage
)
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
import json, sys, os, tempfile
from datetime import datetime

# Import QR generator
sys.path.insert(0, os.path.dirname(__file__))
from generate_qr import generate_upi_qr

# ── Brand colors ──────────────────────────────────────────────
GREEN_DARK   = colors.HexColor("#085041")
GREEN_MID    = colors.HexColor("#0F6E56")
GREEN_LIGHT  = colors.HexColor("#E1F5EE")
GREEN_BORDER = colors.HexColor("#9FE1CB")
GRAY_TEXT    = colors.HexColor("#6B7280")
GRAY_LIGHT   = colors.HexColor("#F9FAFB")
BLACK        = colors.HexColor("#111827")
WHITE        = colors.white
AMBER        = colors.HexColor("#D97706")
RED_SOFT     = colors.HexColor("#DC2626")
AMBER_LIGHT  = colors.HexColor("#FFFBEB")
AMBER_BORDER = colors.HexColor("#FDE68A")

def S(name, **kw):
    base = {
        "shop_name":    dict(fontName="Helvetica-Bold",   fontSize=20, textColor=GREEN_DARK,  alignment=TA_CENTER),
        "tagline":      dict(fontName="Helvetica-Oblique",fontSize=10, textColor=GREEN_MID,   alignment=TA_CENTER),
        "address":      dict(fontName="Helvetica",        fontSize=8,  textColor=GREEN_MID,   alignment=TA_CENTER),
        "bill_title":   dict(fontName="Helvetica-Bold",   fontSize=13, textColor=GREEN_DARK,  alignment=TA_CENTER),
        "order_id":     dict(fontName="Helvetica-Bold",   fontSize=10, textColor=GRAY_TEXT,   alignment=TA_CENTER),
        "label":        dict(fontName="Helvetica",        fontSize=8,  textColor=GRAY_TEXT,   alignment=TA_LEFT),
        "value":        dict(fontName="Helvetica-Bold",   fontSize=9,  textColor=BLACK,       alignment=TA_LEFT),
        "item_name":    dict(fontName="Helvetica",        fontSize=9,  textColor=BLACK,       alignment=TA_LEFT),
        "item_sub":     dict(fontName="Helvetica-Oblique",fontSize=7.5,textColor=GRAY_TEXT,   alignment=TA_LEFT),
        "item_amt":     dict(fontName="Helvetica",        fontSize=9,  textColor=BLACK,       alignment=TA_RIGHT),
        "col_head":     dict(fontName="Helvetica-Bold",   fontSize=8,  textColor=WHITE,       alignment=TA_LEFT),
        "total_label":  dict(fontName="Helvetica",        fontSize=9,  textColor=GRAY_TEXT,   alignment=TA_LEFT),
        "total_val":    dict(fontName="Helvetica-Bold",   fontSize=9,  textColor=BLACK,       alignment=TA_RIGHT),
        "grand_label":  dict(fontName="Helvetica-Bold",   fontSize=11, textColor=GREEN_DARK,  alignment=TA_LEFT),
        "grand_val":    dict(fontName="Helvetica-Bold",   fontSize=11, textColor=GREEN_DARK,  alignment=TA_RIGHT),
        "adv_label":    dict(fontName="Helvetica-Bold",   fontSize=10, textColor=AMBER,       alignment=TA_LEFT),
        "adv_val":      dict(fontName="Helvetica-Bold",   fontSize=10, textColor=AMBER,       alignment=TA_RIGHT),
        "qr_head":      dict(fontName="Helvetica-Bold",   fontSize=10, textColor=GREEN_DARK,  alignment=TA_CENTER),
        "qr_sub":       dict(fontName="Helvetica",        fontSize=8,  textColor=GREEN_MID,   alignment=TA_CENTER),
        "screenshot":   dict(fontName="Helvetica-Bold",   fontSize=9,  textColor=AMBER,       alignment=TA_CENTER),
        "note":         dict(fontName="Helvetica",        fontSize=7.5,textColor=GRAY_TEXT,   alignment=TA_LEFT),
        "footer":       dict(fontName="Helvetica-Oblique",fontSize=8,  textColor=GRAY_TEXT,   alignment=TA_CENTER),
        "footer_id":    dict(fontName="Helvetica",        fontSize=7,  textColor=GRAY_TEXT,   alignment=TA_CENTER),
        "disc_val":     dict(fontName="Helvetica",        fontSize=9,  textColor=RED_SOFT,    alignment=TA_RIGHT),
        "pending":      dict(fontName="Helvetica-Bold",   fontSize=8,  textColor=AMBER,       alignment=TA_RIGHT),
        "paid":         dict(fontName="Helvetica-Bold",   fontSize=8,  textColor=GREEN_MID,   alignment=TA_RIGHT),
    }
    d = base[name].copy()
    d.update(kw)
    return ParagraphStyle(name, **d)


def generate_bill(order: dict, output_path: str, upi_id="amitbakery@upi", payee_name="Amit Bakery"):
    W_page = A4[0]
    doc = SimpleDocTemplate(
        output_path, pagesize=A4,
        rightMargin=15*mm, leftMargin=15*mm,
        topMargin=12*mm, bottomMargin=12*mm
    )
    W = W_page - 30*mm
    story = []

    # ── HEADER ────────────────────────────────────────────────
    story.append(Paragraph("Amit Bakery", S("shop_name")))
    story.append(Paragraph("Baked with love, served with joy", S("tagline")))
    story.append(Paragraph(
        "Shop No. 4, ABC Complex, Pune — 411045  |  +91 98765 43210  |  @AmitBakery",
        S("address")
    ))
    story.append(Spacer(1, 3*mm))
    story.append(HRFlowable(width="100%", thickness=1.5, color=GREEN_MID, spaceAfter=3*mm))

    story.append(Paragraph("ORDER INVOICE", S("bill_title")))
    story.append(Spacer(1, 1*mm))
    story.append(Paragraph(f"Order ID: #{order['order_id']}", S("order_id")))
    story.append(Spacer(1, 4*mm))

    # ── ORDER META ────────────────────────────────────────────
    order_date = order.get("order_date", datetime.now().strftime("%d %b %Y"))
    meta = [
        [Paragraph("Customer", S("label")),  Paragraph(order["customer_name"], S("value")),
         Paragraph("Date", S("label")),      Paragraph(order_date, S("value"))],
        [Paragraph("Phone", S("label")),     Paragraph(order["customer_phone"], S("value")),
         Paragraph("Delivery", S("label")),  Paragraph(f"{order['delivery_date']}  {order.get('delivery_time','')}", S("value"))],
        [Paragraph("Mode", S("label")),      Paragraph(order["delivery_mode"], S("value")),
         Paragraph("Address", S("label")),   Paragraph(order.get("delivery_address", "Shop pickup"), S("value"))],
    ]
    if order.get("cake_message"):
        meta.append([
            Paragraph("Cake message", S("label")),
            Paragraph(f'"{order["cake_message"]}"', S("value")),
            Paragraph("", S("label")), Paragraph("", S("value")),
        ])
    mt = Table(meta, colWidths=[22*mm, 60*mm, 22*mm, 60*mm])
    mt.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,-1), GRAY_LIGHT),
        ("BOX",(0,0),(-1,-1),0.5, GREEN_BORDER),
        ("INNERGRID",(0,0),(-1,-1),0.3, GREEN_BORDER),
        ("TOPPADDING",(0,0),(-1,-1),4), ("BOTTOMPADDING",(0,0),(-1,-1),4),
        ("LEFTPADDING",(0,0),(-1,-1),6), ("RIGHTPADDING",(0,0),(-1,-1),6),
        ("VALIGN",(0,0),(-1,-1),"TOP"),
    ]))
    story.append(mt)
    story.append(Spacer(1, 4*mm))

    # ── ITEMS TABLE ───────────────────────────────────────────
    rows = [[
        Paragraph("Item", S("col_head")),
        Paragraph("Qty", ParagraphStyle("qh", fontName="Helvetica-Bold", fontSize=8, textColor=WHITE, alignment=TA_CENTER)),
        Paragraph("Amount", ParagraphStyle("ah", fontName="Helvetica-Bold", fontSize=8, textColor=WHITE, alignment=TA_RIGHT)),
    ]]
    for item in order["items"]:
        name_cell = [Paragraph(item["name"], S("item_name"))]
        if item.get("sub"):
            name_cell.append(Paragraph(item["sub"], S("item_sub")))
        rows.append([
            name_cell,
            Paragraph(str(item["qty"]), ParagraphStyle("qv", fontName="Helvetica", fontSize=9, textColor=GRAY_TEXT, alignment=TA_CENTER)),
            Paragraph(item["amount"], S("item_amt")),
        ])
    it = Table(rows, colWidths=[W - 40*mm, 18*mm, 22*mm])
    it.setStyle(TableStyle([
        ("BACKGROUND",(0,0),(-1,0), GREEN_DARK),
        ("BOX",(0,0),(-1,-1),0.5, GREEN_BORDER),
        ("LINEBELOW",(0,0),(-1,-2),0.3, GREEN_BORDER),
        ("TOPPADDING",(0,0),(-1,-1),5), ("BOTTOMPADDING",(0,0),(-1,-1),5),
        ("LEFTPADDING",(0,0),(-1,-1),7), ("RIGHTPADDING",(0,0),(-1,-1),7),
        ("VALIGN",(0,0),(-1,-1),"TOP"),
        ("ROWBACKGROUNDS",(0,1),(-1,-1),[WHITE, GRAY_LIGHT]),
    ]))
    story.append(it)
    story.append(Spacer(1, 3*mm))

    # ── TOTALS ────────────────────────────────────────────────
    totals = [
        [Paragraph("Subtotal", S("total_label")),    Paragraph(f"Rs. {order['subtotal']}", S("total_val"))],
        [Paragraph("GST (5%)", S("total_label")),    Paragraph(f"Rs. {order['gst']}", S("total_val"))],
    ]
    if order.get("discount") and str(order["discount"]) not in ("0",""):
        totals.append([Paragraph("Discount", S("total_label")), Paragraph(f"- Rs. {order['discount']}", S("disc_val"))])
    totals.append([Paragraph("Total Payable", S("grand_label")), Paragraph(f"Rs. {order['total']}", S("grand_val"))])
    tt = Table(totals, colWidths=[W - 50*mm, 50*mm])
    tt.setStyle(TableStyle([
        ("LINEABOVE",(0,-1),(-1,-1),1, GREEN_MID),
        ("BACKGROUND",(0,-1),(-1,-1), GREEN_LIGHT),
        ("TOPPADDING",(0,0),(-1,-1),3), ("BOTTOMPADDING",(0,0),(-1,-1),3),
        ("LEFTPADDING",(0,0),(0,-1),0), ("RIGHTPADDING",(0,0),(-1,-1),0),
    ]))
    story.append(tt)
    story.append(Spacer(1, 5*mm))

    # ── QR CODE PAYMENT SECTION ───────────────────────────────
    advance_amount = float(str(order["advance"]).replace(",",""))

    # Generate QR into temp file
    qr_tmp = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    qr_tmp.close()
    generate_upi_qr(
        upi_id=upi_id,
        payee_name=payee_name,
        amount=advance_amount,
        order_id=order["order_id"],
        output_path=qr_tmp.name
    )

    qr_img = RLImage(qr_tmp.name, width=45*mm, height=45*mm)

    pay_info = [
        Paragraph("PAY ADVANCE TO CONFIRM YOUR SLOT", S("qr_head")),
        Spacer(1, 2*mm),
        qr_img,
        Spacer(1, 2*mm),
        Paragraph(f"Scan with GPay / PhonePe / Paytm / BHIM", S("qr_sub")),
        Spacer(1, 1*mm),
        Paragraph(f"UPI ID: {upi_id}", S("qr_sub")),
        Spacer(1, 2*mm),
        Paragraph(f"Amount: Rs. {order['advance']}  (50% advance)", S("adv_label")),
        Spacer(1, 2*mm),
        Paragraph(
            "After payment — send a screenshot of your payment confirmation\nback to this WhatsApp number to confirm your booking.",
            S("screenshot")
        ),
    ]

    pay_table = Table(
        [[pay_info]],
        colWidths=[W]
    )
    pay_table.setStyle(TableStyle([
        ("BOX",(0,0),(-1,-1),1, AMBER),
        ("BACKGROUND",(0,0),(-1,-1), AMBER_LIGHT),
        ("TOPPADDING",(0,0),(-1,-1),10),
        ("BOTTOMPADDING",(0,0),(-1,-1),10),
        ("LEFTPADDING",(0,0),(-1,-1),12),
        ("RIGHTPADDING",(0,0),(-1,-1),12),
        ("ALIGN",(0,0),(-1,-1),"CENTER"),
        ("VALIGN",(0,0),(-1,-1),"TOP"),
    ]))
    story.append(pay_table)
    story.append(Spacer(1, 4*mm))

    # Balance note
    story.append(Paragraph(
        f"Balance due: Rs. {order['balance']} — payable at the time of delivery / pickup.",
        S("note")
    ))
    story.append(Spacer(1, 2*mm))
    story.append(Paragraph(
        "Cancellation: Advance refundable if cancelled more than 24 hours before delivery.",
        S("note")
    ))
    story.append(Spacer(1, 5*mm))

    # ── FOOTER ────────────────────────────────────────────────
    story.append(HRFlowable(width="100%", thickness=0.5, color=GREEN_BORDER, spaceBefore=2*mm, spaceAfter=2*mm))
    story.append(Paragraph(
        "Thank you for choosing Amit Bakery! We can't wait to be part of your celebration. 🎂",
        S("footer")
    ))
    story.append(Paragraph(
        f"Invoice #{order['order_id']}  |  Generated {datetime.now().strftime('%d %b %Y, %I:%M %p')}  |  amitbakery.in",
        S("footer_id")
    ))

    doc.build(story)
    os.unlink(qr_tmp.name)
    return output_path


# ── CLI ────────────────────────────────────────────────────────
if __name__ == "__main__":
    order_json = sys.argv[1] if len(sys.argv) > 1 else None
    out_path   = sys.argv[2] if len(sys.argv) > 2 else "/tmp/bill_with_qr.pdf"

    if order_json:
        order = json.loads(order_json)
    else:
        order = {
            "order_id": "AB-20240628-0001",
            "customer_name": "Rahul Sharma",
            "customer_phone": "+91 98765 43210",
            "order_date": "23 May 2024",
            "delivery_date": "28 June 2024",
            "delivery_time": "7:00 PM",
            "delivery_mode": "Home Delivery",
            "delivery_address": "Baner, near D-Mart, Pune",
            "cake_message": "Happy Birthday Riya!",
            "items": [
                {"name": "Red Velvet Cake",       "sub": "1kg, Eggless", "qty": 1, "amount": "Rs. 1,550"},
                {"name": "Cake message writing",  "sub": '"Happy Birthday Riya!"', "qty": 1, "amount": "FREE"},
                {"name": "Home Delivery charge",  "sub": "Baner, Pune",  "qty": 1, "amount": "Rs. 100"},
                {"name": "Candles set",           "sub": "",             "qty": 1, "amount": "Rs. 50"},
            ],
            "subtotal": "1,700",
            "gst": "85",
            "discount": "55",
            "total": "1,730",
            "advance": "865",
            "balance": "865",
            "payment_status": "Pending",
        }

    result = generate_bill(order, out_path)
    print(f"PDF generated: {result}")

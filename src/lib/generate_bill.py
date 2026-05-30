"""
Amit Bakery — PDF Bill Generator
Usage: Called from Next.js API route via python subprocess or directly.
Only the order data changes — layout/branding is fixed.
"""

from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table,
    TableStyle, HRFlowable
)
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT, TA_RIGHT
from reportlab.platypus import Flowable
import json, sys, os
from datetime import datetime

# ── Brand colors ──────────────────────────────────────────────
GREEN_DARK  = colors.HexColor("#085041")
GREEN_MID   = colors.HexColor("#0F6E56")
GREEN_LIGHT = colors.HexColor("#E1F5EE")
GREEN_BORDER= colors.HexColor("#9FE1CB")
GRAY_TEXT   = colors.HexColor("#6B7280")
GRAY_LIGHT  = colors.HexColor("#F9FAFB")
BLACK       = colors.HexColor("#111827")
WHITE       = colors.white
AMBER       = colors.HexColor("#D97706")
RED_SOFT    = colors.HexColor("#DC2626")

# ── Styles ─────────────────────────────────────────────────────
def make_styles():
    return {
        "shop_name": ParagraphStyle("shop_name",
            fontName="Helvetica-Bold", fontSize=20,
            textColor=GREEN_DARK, alignment=TA_CENTER, spaceAfter=2),
        "tagline": ParagraphStyle("tagline",
            fontName="Helvetica-Oblique", fontSize=10,
            textColor=GREEN_MID, alignment=TA_CENTER, spaceAfter=2),
        "address": ParagraphStyle("address",
            fontName="Helvetica", fontSize=8,
            textColor=GREEN_MID, alignment=TA_CENTER, spaceAfter=0),
        "bill_title": ParagraphStyle("bill_title",
            fontName="Helvetica-Bold", fontSize=13,
            textColor=GREEN_DARK, alignment=TA_CENTER, spaceAfter=0),
        "order_id": ParagraphStyle("order_id",
            fontName="Helvetica-Bold", fontSize=10,
            textColor=GRAY_TEXT, alignment=TA_CENTER, spaceAfter=0),
        "label": ParagraphStyle("label",
            fontName="Helvetica", fontSize=8,
            textColor=GRAY_TEXT, alignment=TA_LEFT),
        "value": ParagraphStyle("value",
            fontName="Helvetica-Bold", fontSize=9,
            textColor=BLACK, alignment=TA_LEFT),
        "item_name": ParagraphStyle("item_name",
            fontName="Helvetica", fontSize=9,
            textColor=BLACK, alignment=TA_LEFT),
        "item_sub": ParagraphStyle("item_sub",
            fontName="Helvetica-Oblique", fontSize=7.5,
            textColor=GRAY_TEXT, alignment=TA_LEFT),
        "item_amt": ParagraphStyle("item_amt",
            fontName="Helvetica", fontSize=9,
            textColor=BLACK, alignment=TA_RIGHT),
        "total_label": ParagraphStyle("total_label",
            fontName="Helvetica", fontSize=9,
            textColor=GRAY_TEXT, alignment=TA_LEFT),
        "total_val": ParagraphStyle("total_val",
            fontName="Helvetica-Bold", fontSize=9,
            textColor=BLACK, alignment=TA_RIGHT),
        "grand_label": ParagraphStyle("grand_label",
            fontName="Helvetica-Bold", fontSize=11,
            textColor=GREEN_DARK, alignment=TA_LEFT),
        "grand_val": ParagraphStyle("grand_val",
            fontName="Helvetica-Bold", fontSize=11,
            textColor=GREEN_DARK, alignment=TA_RIGHT),
        "advance_label": ParagraphStyle("advance_label",
            fontName="Helvetica-Bold", fontSize=10,
            textColor=AMBER, alignment=TA_LEFT),
        "advance_val": ParagraphStyle("advance_val",
            fontName="Helvetica-Bold", fontSize=10,
            textColor=AMBER, alignment=TA_RIGHT),
        "footer": ParagraphStyle("footer",
            fontName="Helvetica-Oblique", fontSize=8,
            textColor=GRAY_TEXT, alignment=TA_CENTER, spaceAfter=2),
        "footer_id": ParagraphStyle("footer_id",
            fontName="Helvetica", fontSize=7,
            textColor=GRAY_TEXT, alignment=TA_CENTER),
        "status_pending": ParagraphStyle("status_pending",
            fontName="Helvetica-Bold", fontSize=8,
            textColor=AMBER, alignment=TA_RIGHT),
        "status_paid": ParagraphStyle("status_paid",
            fontName="Helvetica-Bold", fontSize=8,
            textColor=GREEN_MID, alignment=TA_RIGHT),
        "note": ParagraphStyle("note",
            fontName="Helvetica", fontSize=7.5,
            textColor=GRAY_TEXT, alignment=TA_LEFT),
    }


def generate_bill(order: dict, output_path: str):
    """
    order = {
        order_id, customer_name, customer_phone,
        order_date (ISO string), delivery_date, delivery_time,
        delivery_mode (Pickup/Delivery), delivery_address,
        items: [{name, sub, qty, amount}],
        cake_message,
        subtotal, gst, discount, total,
        advance, balance,
        payment_status (Pending/Paid),
        payment_link
    }
    """
    S = make_styles()
    doc = SimpleDocTemplate(
        output_path,
        pagesize=A4,
        rightMargin=15*mm, leftMargin=15*mm,
        topMargin=12*mm, bottomMargin=12*mm
    )

    W = A4[0] - 30*mm  # usable width
    story = []

    # ── HEADER ────────────────────────────────────────────────
    story.append(Paragraph("Amit Bakery", S["shop_name"]))
    story.append(Paragraph("Baked with love, served with joy", S["tagline"]))
    story.append(Paragraph(
        "Shop No. 4, ABC Complex, Pune — 411045 | +91 98765 43210 | @AmitBakery",
        S["address"]
    ))
    story.append(Spacer(1, 3*mm))
    story.append(HRFlowable(width="100%", thickness=1.5,
                             color=GREEN_MID, spaceAfter=3*mm))

    # ── BILL TITLE + ORDER ID ─────────────────────────────────
    story.append(Paragraph("ORDER INVOICE", S["bill_title"]))
    story.append(Spacer(1, 1*mm))
    story.append(Paragraph(f"Order ID: #{order['order_id']}", S["order_id"]))
    story.append(Spacer(1, 4*mm))

    # ── ORDER META TABLE ──────────────────────────────────────
    order_date_fmt = order.get("order_date", datetime.now().strftime("%d %b %Y"))
    meta_data = [
        [Paragraph("Customer", S["label"]),
         Paragraph(order["customer_name"], S["value"]),
         Paragraph("Date", S["label"]),
         Paragraph(order_date_fmt, S["value"])],
        [Paragraph("Phone", S["label"]),
         Paragraph(order["customer_phone"], S["value"]),
         Paragraph("Delivery", S["label"]),
         Paragraph(f"{order['delivery_date']} {order['delivery_time']}", S["value"])],
        [Paragraph("Mode", S["label"]),
         Paragraph(order["delivery_mode"], S["value"]),
         Paragraph("Address", S["label"]),
         Paragraph(order.get("delivery_address", "—"), S["value"])],
    ]
    if order.get("cake_message"):
        meta_data.append([
            Paragraph("Cake message", S["label"]),
            Paragraph(f'"{order["cake_message"]}"', S["value"]),
            Paragraph("", S["label"]),
            Paragraph("", S["value"]),
        ])

    meta_table = Table(meta_data, colWidths=[22*mm, 60*mm, 22*mm, 60*mm])
    meta_table.setStyle(TableStyle([
        ("BACKGROUND", (0,0), (-1,-1), GRAY_LIGHT),
        ("BOX", (0,0), (-1,-1), 0.5, GREEN_BORDER),
        ("INNERGRID", (0,0), (-1,-1), 0.3, GREEN_BORDER),
        ("TOPPADDING", (0,0), (-1,-1), 4),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4),
        ("LEFTPADDING", (0,0), (-1,-1), 6),
        ("RIGHTPADDING", (0,0), (-1,-1), 6),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 4*mm))

    # ── ITEMS TABLE ───────────────────────────────────────────
    item_header = [
        Paragraph("Item", ParagraphStyle("th", fontName="Helvetica-Bold",
                  fontSize=8, textColor=WHITE, alignment=TA_LEFT)),
        Paragraph("Qty", ParagraphStyle("th", fontName="Helvetica-Bold",
                  fontSize=8, textColor=WHITE, alignment=TA_CENTER)),
        Paragraph("Amount", ParagraphStyle("th", fontName="Helvetica-Bold",
                  fontSize=8, textColor=WHITE, alignment=TA_RIGHT)),
    ]
    rows = [item_header]
    for item in order["items"]:
        name_block = Paragraph(item["name"], S["item_name"])
        if item.get("sub"):
            name_cell = [name_block, Paragraph(item["sub"], S["item_sub"])]
        else:
            name_cell = name_block
        rows.append([
            name_cell,
            Paragraph(str(item["qty"]), ParagraphStyle("qty",
                fontName="Helvetica", fontSize=9,
                textColor=GRAY_TEXT, alignment=TA_CENTER)),
            Paragraph(item["amount"], S["item_amt"]),
        ])

    items_table = Table(rows, colWidths=[W - 40*mm, 18*mm, 22*mm])
    item_style = [
        ("BACKGROUND", (0,0), (-1,0), GREEN_DARK),
        ("TEXTCOLOR", (0,0), (-1,0), WHITE),
        ("BOX", (0,0), (-1,-1), 0.5, GREEN_BORDER),
        ("LINEBELOW", (0,0), (-1,-2), 0.3, GREEN_BORDER),
        ("TOPPADDING", (0,0), (-1,-1), 5),
        ("BOTTOMPADDING", (0,0), (-1,-1), 5),
        ("LEFTPADDING", (0,0), (-1,-1), 7),
        ("RIGHTPADDING", (0,0), (-1,-1), 7),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
        ("ROWBACKGROUNDS", (0,1), (-1,-1), [WHITE, GRAY_LIGHT]),
    ]
    items_table.setStyle(TableStyle(item_style))
    story.append(items_table)
    story.append(Spacer(1, 3*mm))

    # ── TOTALS ────────────────────────────────────────────────
    totals_data = [
        [Paragraph("Subtotal", S["total_label"]),
         Paragraph(f"Rs. {order['subtotal']}", S["total_val"])],
        [Paragraph(f"GST (5%)", S["total_label"]),
         Paragraph(f"Rs. {order['gst']}", S["total_val"])],
    ]
    if order.get("discount") and order["discount"] != "0":
        totals_data.append([
            Paragraph("Discount", S["total_label"]),
            Paragraph(f"- Rs. {order['discount']}", ParagraphStyle("disc",
                fontName="Helvetica", fontSize=9,
                textColor=RED_SOFT, alignment=TA_RIGHT)),
        ])
    totals_data.append([
        Paragraph("Total Payable", S["grand_label"]),
        Paragraph(f"Rs. {order['total']}", S["grand_val"]),
    ])

    totals_table = Table(totals_data, colWidths=[W - 50*mm, 50*mm])
    totals_table.setStyle(TableStyle([
        ("ALIGN", (0,0), (-1,-1), "RIGHT"),
        ("LINEABOVE", (0,-1), (-1,-1), 1, GREEN_MID),
        ("TOPPADDING", (0,0), (-1,-1), 3),
        ("BOTTOMPADDING", (0,0), (-1,-1), 3),
        ("RIGHTPADDING", (0,0), (-1,-1), 0),
        ("LEFTPADDING", (0,0), (0,-1), 0),
        ("BACKGROUND", (0,-1), (-1,-1), GREEN_LIGHT),
    ]))
    story.append(totals_table)
    story.append(Spacer(1, 4*mm))

    # ── PAYMENT ───────────────────────────────────────────────
    status_style = S["status_paid"] if order["payment_status"] == "Paid" else S["status_pending"]
    pay_data = [
        [Paragraph("ADVANCE PAYMENT (50%)", S["advance_label"]),
         Paragraph(f"Rs. {order['advance']}", S["advance_val"])],
        [Paragraph("Balance due at delivery", S["total_label"]),
         Paragraph(f"Rs. {order['balance']}", S["total_val"])],
        [Paragraph("Payment status", S["label"]),
         Paragraph(order["payment_status"].upper(), status_style)],
    ]
    if order.get("payment_link") and order["payment_status"] != "Paid":
        pay_data.append([
            Paragraph("Pay advance via:", S["label"]),
            Paragraph(order["payment_link"], ParagraphStyle("link",
                fontName="Helvetica", fontSize=8,
                textColor=colors.HexColor("#185FA5"), alignment=TA_RIGHT)),
        ])

    pay_table = Table(pay_data, colWidths=[W - 50*mm, 50*mm])
    pay_table.setStyle(TableStyle([
        ("BOX", (0,0), (-1,-1), 0.5, AMBER),
        ("BACKGROUND", (0,0), (-1,-1), colors.HexColor("#FFFBEB")),
        ("TOPPADDING", (0,0), (-1,-1), 4),
        ("BOTTOMPADDING", (0,0), (-1,-1), 4),
        ("LEFTPADDING", (0,0), (-1,-1), 7),
        ("RIGHTPADDING", (0,0), (-1,-1), 7),
        ("INNERGRID", (0,0), (-1,-1), 0.3, colors.HexColor("#FDE68A")),
    ]))
    story.append(pay_table)
    story.append(Spacer(1, 3*mm))

    # ── NOTES ─────────────────────────────────────────────────
    story.append(Paragraph(
        "Note: Please keep this invoice for your reference. "
        "Balance payment is due at the time of delivery/pickup. "
        "For cancellations 24 hrs before delivery, advance is refundable.",
        S["note"]
    ))
    story.append(Spacer(1, 5*mm))

    # ── FOOTER ────────────────────────────────────────────────
    story.append(HRFlowable(width="100%", thickness=0.5,
                             color=GREEN_BORDER, spaceBefore=2*mm, spaceAfter=2*mm))
    story.append(Paragraph(
        "Thank you for choosing Amit Bakery! We look forward to being part of your celebration. 🎂",
        S["footer"]
    ))
    story.append(Paragraph(
        f"Invoice #{order['order_id']} | Generated {datetime.now().strftime('%d %b %Y, %I:%M %p')} | amitbakery.in",
        S["footer_id"]
    ))

    doc.build(story)
    return output_path


# ── CLI entry (called from Next.js subprocess) ─────────────────
if __name__ == "__main__":
    order_json = sys.argv[1] if len(sys.argv) > 1 else None
    out_path   = sys.argv[2] if len(sys.argv) > 2 else "/tmp/bill.pdf"

    if order_json:
        order = json.loads(order_json)
    else:
        # Sample data for testing
        order = {
            "order_id": "AB-2024-0628",
            "customer_name": "Rahul Sharma",
            "customer_phone": "+91 98765 43210",
            "order_date": "23 May 2024",
            "delivery_date": "28 June 2024",
            "delivery_time": "7:00 PM",
            "delivery_mode": "Home Delivery",
            "delivery_address": "Baner, near D-Mart, Pune",
            "cake_message": "Happy Birthday Riya!",
            "items": [
                {"name": "Red Velvet Cake", "sub": "1kg, Eggless", "qty": 1, "amount": "Rs. 1,550"},
                {"name": "Cake message writing", "sub": '"Happy Birthday Riya!"', "qty": 1, "amount": "FREE"},
                {"name": "Home Delivery charge", "sub": "Baner, Pune", "qty": 1, "amount": "Rs. 100"},
                {"name": "Candles set", "sub": "", "qty": 1, "amount": "Rs. 50"},
            ],
            "subtotal": "1,700",
            "gst": "85",
            "discount": "55",
            "total": "1,730",
            "advance": "865",
            "balance": "865",
            "payment_status": "Pending",
            "payment_link": "razorpay.com/l/amitbakery-xxxx",
        }

    result = generate_bill(order, out_path)
    print(f"PDF generated: {result}")

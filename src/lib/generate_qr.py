"""
Generates a UPI payment QR code image for Amit Bakery.
The QR encodes a UPI deep link — scannable by GPay, PhonePe, Paytm, BHIM.
"""
import qrcode
from qrcode.image.styledpil import StyledPilImage
from qrcode.image.styles.moduledrawers import RoundedModuleDrawer
from PIL import Image, ImageDraw, ImageFont
import sys, os

def generate_upi_qr(
    upi_id: str,
    payee_name: str,
    amount: float,
    order_id: str,
    output_path: str
):
    # UPI deep link format
    upi_url = (
        f"upi://pay?pa={upi_id}"
        f"&pn={payee_name.replace(' ', '%20')}"
        f"&am={amount:.2f}"
        f"&tn=Order%20{order_id}"
        f"&cu=INR"
    )

    # Generate QR
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_H,
        box_size=10,
        border=2,
    )
    qr.add_data(upi_url)
    qr.make(fit=True)

    qr_img = qr.make_image(
        image_factory=StyledPilImage,
        module_drawer=RoundedModuleDrawer(),
        fill_color="#085041",
        back_color="white"
    ).convert("RGB")

    # Canvas with branding
    qr_size = qr_img.size[0]
    canvas_w = qr_size + 60
    canvas_h = qr_size + 160
    canvas = Image.new("RGB", (canvas_w, canvas_h), "#E1F5EE")

    # Paste QR centered
    qr_x = (canvas_w - qr_size) // 2
    canvas.paste(qr_img, (qr_x, 70))

    draw = ImageDraw.Draw(canvas)

    # Header text
    try:
        font_bold  = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 20)
        font_reg   = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 14)
        font_small = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 12)
    except:
        font_bold = font_reg = font_small = ImageFont.load_default()

    # Shop name top
    draw.text((canvas_w//2, 20), "Amit Bakery", font=font_bold,
              fill="#085041", anchor="mm")
    draw.text((canvas_w//2, 44), "Scan to pay advance", font=font_reg,
              fill="#0F6E56", anchor="mm")

    # Amount + order bottom
    y_bottom = qr_size + 85
    draw.text((canvas_w//2, y_bottom),
              f"Amount: Rs.{amount:.0f}",
              font=font_bold, fill="#085041", anchor="mm")
    draw.text((canvas_w//2, y_bottom + 26),
              f"Order #{order_id}",
              font=font_reg, fill="#0F6E56", anchor="mm")
    draw.text((canvas_w//2, y_bottom + 46),
              f"UPI: {upi_id}",
              font=font_small, fill="#3B7A6A", anchor="mm")
    draw.text((canvas_w//2, y_bottom + 64),
              "GPay  |  PhonePe  |  Paytm  |  BHIM",
              font=font_small, fill="#3B7A6A", anchor="mm")

    # Rounded border
    border_draw = ImageDraw.Draw(canvas)
    border_draw.rounded_rectangle(
        [4, 4, canvas_w-4, canvas_h-4],
        radius=16, outline="#9FE1CB", width=2
    )

    canvas.save(output_path, "PNG", quality=95)
    print(f"QR saved: {output_path}")
    return output_path


if __name__ == "__main__":
    generate_upi_qr(
        upi_id="amitbakery@upi",
        payee_name="Amit Bakery",
        amount=865.00,
        order_id="AB-20240628-0001",
        output_path="/tmp/payment_qr.png"
    )

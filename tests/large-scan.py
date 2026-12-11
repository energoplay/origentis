"""Generate a deterministic 18-page PDF: 16 raster pages, one blank, one digital."""
from io import BytesIO
from pathlib import Path
import os
import sys
from PIL import Image, ImageDraw, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

out = Path(sys.argv[1])
out.mkdir(exist_ok=True, parents=True)
pdf = canvas.Canvas(str(out / "control.pdf"), pagesize=(432, 550), invariant=True)
font = ImageFont.truetype("DejaVuSans.ttf", 28)
raster_lines = [
    "Calibrating the optical alignment of",
    "the municipal telescope required an",
    "ingenious adjustment to the locking",
    "mechanism beneath the raised platform.",
]
for page in range(1, 17):
    image = Image.new("L", (720, 917), "white")
    draw = ImageDraw.Draw(image)
    content = raster_lines if page == 16 else [
        "This laboratory archive preserves",
        "the historical growth of orchids.",
        f"This is record {page} of the collection.",
    ]
    for row, line in enumerate(content):
        draw.text((64, 86 + 42 * row), line, font=font, fill="black")
    png = BytesIO()
    image.save(png, "PNG")
    png.seek(0)
    pdf.drawImage(ImageReader(png), 0, 0, width=432, height=550)
    pdf.showPage()
if os.getenv("WITH_UNREADABLE") == "1":
    image = Image.new("L", (720, 917), "white")
    ImageDraw.Draw(image).rectangle((130, 120, 650, 540), fill="black")
    png = BytesIO()
    image.save(png, "PNG")
    png.seek(0)
    pdf.drawImage(ImageReader(png), 0, 0, width=432, height=550)
pdf.showPage()
pdf.drawString(35, 475, "Appendix")
pdf.showPage()
pdf.save()
(out / "source.txt").write_text(" ".join(raster_lines), encoding="utf-8")

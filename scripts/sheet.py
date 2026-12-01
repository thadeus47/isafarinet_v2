"""Tile a shoot folder into one contact sheet: python3 scripts/sheet.py <dir> [cols] [thumb_width]"""
import sys, os, glob
from PIL import Image, ImageDraw
d = sys.argv[1]; cols = int(sys.argv[2]) if len(sys.argv) > 2 else 4; tw = int(sys.argv[3]) if len(sys.argv) > 3 else 480
files = sorted(glob.glob(os.path.join(d, "[0-9]*.png")))
ims = [Image.open(f).convert("RGB") for f in files]
th = int(ims[0].height * tw / ims[0].width)
rows = (len(ims) + cols - 1) // cols
sheet = Image.new("RGB", (cols * tw, rows * (th + 18)), (20, 20, 20))
dr = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(files, ims)):
    x, y = (i % cols) * tw, (i // cols) * (th + 18)
    sheet.paste(im.resize((tw, th)), (x, y + 18))
    dr.text((x + 4, y + 3), os.path.basename(f), fill=(230, 230, 230))
sheet.save(os.path.join(d, "sheet.jpg"), quality=85)
print(os.path.join(d, "sheet.jpg"))

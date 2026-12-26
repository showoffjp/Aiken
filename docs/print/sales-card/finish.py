from PIL import Image
import glob, os
import os; d = os.path.dirname(os.path.abspath(__file__)) + '/'
for f in sorted(glob.glob(d + '*-bleed.png')):
    i = Image.open(f).convert('RGB')
    w, h = i.size
    bx = round(w * 0.125 / 6.25); by = round(h * 0.125 / 4.25)
    # Trimmed 6x4 at 300 dpi (1800x1200): what a photo lab (Walgreens, CVS, Costco) expects.
    t = i.crop((bx, by, w - bx, h - by)).resize((1800, 1200), Image.LANCZOS)
    t.save(f.replace('-bleed.png', '-6x4.jpg'), quality=95, dpi=(300, 300))
    # With 1/8" bleed at 300 dpi (1875x1275): what a print shop (Vistaprint, local printer) expects.
    i.resize((1875, 1275), Image.LANCZOS).save(f, dpi=(300, 300))
    print(os.path.basename(f), i.size)

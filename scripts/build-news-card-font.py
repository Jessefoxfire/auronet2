"""Prepare a small bitmap typeface for server-rendered bulletin images.

Run only when changing the card's typeface. Normal Site builds use the checked-in
data and do not require Python or Pillow in production.
"""
import base64
import gzip
import json
from pathlib import Path
from PIL import Image, ImageFont
import reportlab

root = Path(__file__).resolve().parents[1]
font_dir = Path(reportlab.__file__).parent / 'fonts'
font = ImageFont.truetype(str(font_dir / 'VeraBd.ttf'), 72)
characters = ''.join(chr(i) for i in range(32, 592)) + '‘’“”–—…€•'
pixels = bytearray()
glyphs = {}
missing = bytes(font.getmask('\uffff'))
for char in characters:
    mask = font.getmask(char, mode='L')
    if bytes(mask) == missing and char != '?':
        continue
    left, top, right, bottom = font.getbbox(char)
    glyphs[char] = [len(pixels), mask.size[0], mask.size[1], left, top, round(font.getlength(char), 3)]
    pixels.extend(bytes(mask))
logo = Image.open(root / 'web/assets/pwa/icon-512.png').convert('RGB').resize((88, 88), Image.Resampling.LANCZOS)
data = {'size': 72, 'glyphs': glyphs, 'pixels': base64.b64encode(gzip.compress(bytes(pixels), mtime=0)).decode(), 'logo': base64.b64encode(gzip.compress(logo.tobytes(), mtime=0)).decode()}
(root / 'server/news-card-font.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
(root / 'server/news-card-font-LICENSE.txt').write_text((font_dir / 'bitstream-vera-license.txt').read_text())

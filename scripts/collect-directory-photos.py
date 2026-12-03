"""Prepare private browser-exported profile pictures; no directory data enters source."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import unquote
from PIL import Image, ImageOps

parser = argparse.ArgumentParser()
parser.add_argument('--assets-root', required=True)
args = parser.parse_args()
root = Path('.local/aiis-directory')
directory = json.loads((root / 'validated-copy.json').read_text())
valid = {unquote(r.get('photoSourceUrl', '')) for r in directory['people']
         if r.get('photoSourceUrl') and 'auroville.png' not in r['photoSourceUrl']
         and r['photoSourceUrl'].lower().endswith(('.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'))}
found = {}
for manifest in Path(args.assets_root).glob('*/manifest.json'):
    for asset in json.loads(manifest.read_text()).get('assets', []):
        url = unquote(asset.get('url', ''))
        if url in valid and asset.get('kind') == 'image' and Path(asset.get('path', '')).is_file():
            found[url] = asset['path']
output = root / 'photos'
images = output / 'prepared'
images.mkdir(parents=True, exist_ok=True)
prepared, failures = {}, 0
for url, path in found.items():
    target = images / (hashlib.sha256(url.encode()).hexdigest() + '.jpg')
    try:
        if not target.exists():
            with Image.open(path) as source:
                if source.width * source.height > 50_000_000:
                    raise ValueError('Image too large')
                image = ImageOps.exif_transpose(source).convert('RGBA')
                image.thumbnail((512, 512), Image.Resampling.LANCZOS)
                background = Image.new('RGB', image.size, 'white')
                background.paste(image, mask=image.getchannel('A'))
                background.save(target, format='JPEG', quality=86)
                target.chmod(0o600)
        prepared[url] = str(target)
    except Exception:
        failures += 1
(output / 'prepared-index.json').write_text(json.dumps(prepared))
(output / 'prepared-index.json').chmod(0o600)
print(json.dumps({'collectedUniquePictures': len(found), 'preparedPictures': len(prepared), 'unreadablePictures': failures}))

#!/bin/sh
# Copy the repository's Atlas tiles and data into the iOS app bundle resources.
# Run this before `xcodegen generate` / building. Safe to run repeatedly.
# Requires python3 (macOS and Linux both ship one).
set -eu
cd "$(dirname "$0")/.."
resources=ios/EQLAtlas/Resources
mkdir -p "$resources/AtlasTiles" "$resources/Overviews"
rsync -a --delete web/norrath-atlas-32k_files/ "$resources/AtlasTiles/"
cp web/norrath-atlas-labels.json "$resources/labels.json"
cp web/zone-exits.json "$resources/zone-exits.json"

python3 - <<'PY'
import json
from pathlib import Path
root = Path('.')
resources = root/'ios/EQLAtlas/Resources'
labels = {l['id']: l['name'] for l in json.loads((root/'web/norrath-atlas-labels.json').read_text())['labels']}
zones = []
for meta in sorted((root/'pages-maps').glob('*-overview.json')):
    data = json.loads(meta.read_text())
    zone, png = data.get('zone'), meta.with_suffix('.png')
    if not zone or not png.exists():
        continue
    (resources/'Overviews'/f'{zone}.png').write_bytes(png.read_bytes())
    zones.append({'id': zone, 'name': labels.get(zone, zone), 'file': f'{zone}.png'})
(resources/'zones.json').write_text(json.dumps(zones, indent=1) + '\n')
print(f'Prepared {len(list((resources/"AtlasTiles").glob("*/**/*.jpeg")))} Atlas tiles and {len(zones)} zone overviews.')
PY

# The committed 1024px marketing icon is regenerated here when a resizer is available.
icon=ios/EQLAtlas/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png
if [ ! -f "$icon" ]; then
  python3 - <<'PY' 2>/dev/null || true
from PIL import Image
Image.open('web/icons/icon-512.png').convert('RGBA').resize((1024, 1024), Image.Resampling.LANCZOS).save('ios/EQLAtlas/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png')
print('Generated the 1024px app icon.')
PY
fi
if [ ! -f "$icon" ] && command -v sips >/dev/null 2>&1; then
  sips -z 1024 1024 web/icons/icon-512.png --out "$icon" >/dev/null
fi
if [ ! -f "$icon" ]; then
  echo "warning: AppIcon-1024.png is missing; install Pillow or run on macOS to generate it." >&2
fi

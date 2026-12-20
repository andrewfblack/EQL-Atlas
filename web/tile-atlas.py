#!/usr/bin/env python3
"""Export a 32K atlas to the Deep Zoom layout used by the web and desktop apps."""
import argparse
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from math import ceil

from PIL import Image

TILE, OVERLAP = 512, 2
STEM = 'norrath-atlas-32k'


def export(source, output):
    Image.MAX_IMAGE_PIXELS = 32768 * 32768
    with Image.open(source) as image:
        width, height = image.size
        if width != 32768 or not 1 <= height <= 32768:
            raise ValueError('Expected an atlas 32768 pixels wide and at most 32768 pixels tall')
        image.load()
        level_image = image if image.mode == 'RGB' else image.convert('RGB')
    output.mkdir(parents=True, exist_ok=True)
    descriptor = output / f'{STEM}.dzi'
    if descriptor.exists():
        raise FileExistsError(descriptor)
    tile_root = output / f'{STEM}_files'
    tile_root.mkdir()  # Stage in a new directory; never overwrite an existing pyramid.
    with ThreadPoolExecutor(max_workers=6) as pool:
        for level in range((max(width, height) - 1).bit_length(), -1, -1):
            w, h = level_image.size
            folder = tile_root / str(level)
            folder.mkdir()

            def save_tile(position):
                x, y = position
                bounds = (max(0, x*TILE-OVERLAP), max(0, y*TILE-OVERLAP),
                          min(w, (x+1)*TILE+OVERLAP), min(h, (y+1)*TILE+OVERLAP))
                with level_image.crop(bounds) as tile:
                    tile.save(folder / f'{x}_{y}.jpeg', quality=86, optimize=True)

            for _ in pool.map(save_tile, ((x, y) for y in range(ceil(h/TILE)) for x in range(ceil(w/TILE)))):
                pass
            if level:
                next_image = level_image.resize((ceil(w/2), ceil(h/2)), Image.Resampling.LANCZOS)
                level_image.close()
                level_image = next_image
    level_image.close()
    descriptor.write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<Image xmlns="http://schemas.microsoft.com/deepzoom/2008" Format="jpeg" Overlap="{OVERLAP}" TileSize="{TILE}">
  <Size Width="{width}" Height="{height}" />
</Image>
''', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path, help='staging directory for the descriptor and tiles')
    args = parser.parse_args()
    export(args.source, args.output)

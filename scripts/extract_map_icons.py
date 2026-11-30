"""Cuts the game's map icons into public/images/maps/icons/map/<slice>.webp.

The icons are the slices of interface/interfacecore/maps/mapicons.xml, cut from
its texture (mapmarkers01.dds). src/components/map/mapIcons.ts maps the icon
numbers to these slices.

Usage: python scripts/extract_map_icons.py <interface/interfacecore/maps>
Needs Pillow.
"""

import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'public/images/maps/icons/map'


def main() -> None:
    maps = Path(sys.argv[1])
    # The game's TinyXML lets a bare "&" pass; ElementTree doesn't.
    text = (maps / 'mapicons.xml').read_text(encoding='utf-8', errors='replace')
    root = ET.fromstring(text.replace('&', '&amp;'))

    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.webp'):
        old.unlink()

    count = 0
    for texture in root.iter('Texture'):
        # The file is named like "Maps/MapMarkers01.dds"; on disk it's lower case.
        sheet = Image.open(maps / Path(texture.get('file')).name.lower()).convert('RGBA')
        for piece in texture.iter('Slice'):
            left, top = int(piece.get('left')), int(piece.get('top'))
            width, height = int(piece.get('width')), int(piece.get('height'))
            icon = sheet.crop((left, top, left + width, top + height))
            icon.save(OUT / f"{piece.get('id')}.webp", lossless=True)
            count += 1
    print(f'{count} icons in {OUT}')


if __name__ == '__main__':
    main()

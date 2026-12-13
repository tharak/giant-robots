#!/usr/bin/env python3
"""Cuts every sprite out of a sprite atlas into its own PNG, so each can be replaced on its own.

    python3 tools/split_atlas.py [web/assets/atlas.json] [web/assets/sprites]

The atlas is TexturePacker's JSON (textures[].frames[] with filename and frame). Sprite
`pawns/villager` is written to `<out>/pawns/villager.png`. A texture whose image is missing is
skipped. A sprite already in `<out>` is kept unless --force is given, so replaced sprites survive
a second run.
"""
import json
import sys
from pathlib import Path

from PIL import Image


def main(args):
    force = '--force' in args
    args = [a for a in args if a != '--force']
    atlas = Path(args[0] if args else 'web/assets/atlas.json')
    out = Path(args[1] if len(args) > 1 else atlas.parent / 'sprites')
    data = json.loads(atlas.read_text())
    written = kept = 0
    for texture in data['textures']:
        image_path = atlas.parent / texture['image']
        if not image_path.exists():
            print(f'skipped {texture["image"]}: not found')
            continue
        sheet = Image.open(image_path).convert('RGBA')
        for f in texture['frames']:
            target = out / f'{f["filename"]}.png'
            if target.exists() and not force:
                kept += 1
                continue
            r = f['frame']
            sprite = sheet.crop((r['x'], r['y'], r['x'] + r['w'], r['y'] + r['h']))
            if f.get('rotated'):
                sprite = sprite.rotate(90, expand=True)
            # Put a trimmed sprite back at its place in its untrimmed size.
            src, place = f['sourceSize'], f['spriteSourceSize']
            if (src['w'], src['h']) != sprite.size:
                full = Image.new('RGBA', (src['w'], src['h']))
                full.paste(sprite, (place['x'], place['y']))
                sprite = full
            target.parent.mkdir(parents=True, exist_ok=True)
            sprite.save(target)
            written += 1
    print(f'{written} sprites written, {kept} kept, in {out}')


if __name__ == '__main__':
    main(sys.argv[1:])

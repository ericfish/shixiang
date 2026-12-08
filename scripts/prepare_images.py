"""Create local previews and numbered contact sheets without changing downloaded images."""
import json
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parents[1]


def prepare():
    sheet_dir = ROOT / '.local/contact-sheets'
    sheet_dir.mkdir(parents=True, exist_ok=True)
    for file in sorted((ROOT / 'sources/xiaohongshu').glob('*.json')):
        post = json.loads(file.read_text())
        images = [im for im in post['images'] if im.get('path')]
        if not images:
            continue
        columns = min(4, len(images))
        tile_w, tile_h = 320, 282
        sheet = Image.new('RGB', (columns * tile_w, math.ceil(len(images) / columns) * tile_h), '#eeeeeb')
        draw = ImageDraw.Draw(sheet)
        for n, record in enumerate(images):
            original = Image.open(ROOT / record['path'])
            original = ImageOps.exif_transpose(original).convert('RGB')
            thumb = original.copy()
            thumb.thumbnail((720, 900))
            relative = f'assets/thumbnails/{post["id"]}/{record["order"]:02d}.jpg'
            target = ROOT / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            thumb.save(target, quality=86, optimize=True)
            preview = original.copy()
            preview.thumbnail((tile_w-12, tile_h-28))
            x, y = (n % columns) * tile_w, (n // columns) * tile_h
            sheet.paste(preview, (x + (tile_w-preview.width)//2, y + 20 + (tile_h-24-preview.height)//2))
            draw.text((x+8, y+4), f'{record["order"]:02d} | {original.width}x{original.height}', fill='#202020')
            record['thumbnail'] = relative
            record['width'], record['height'] = original.size
        sheet.save(sheet_dir / f'{post["id"]}.jpg', quality=90)
        file.write_text(json.dumps(post, ensure_ascii=False, indent=2)+'\n')
    print('Thumbnails and contact sheets ready.')


if __name__ == '__main__':
    prepare()

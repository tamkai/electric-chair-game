"""Codex で描いた元絵を、ゲームで使う大きさにして onboro/img/ に置く。
使い方: python3 onboro/tools/prepare_art.py <元絵のフォルダ>
乗組員は 1920x740（4ポーズ横並び。crew-Nb は追加の4ポーズ）、装置は devices.webp と、部品の位置を書いた boxes.json。"""
import json
import sys
from pathlib import Path
from PIL import Image

src, out = Path(sys.argv[1]), Path(__file__).parent.parent / 'img'
out.mkdir(exist_ok=True)


def save(im, name):
    im.save(out / f'{name}.webp', quality=82, method=6)
    print(name, im.size, (out / f'{name}.webp').stat().st_size // 1024, 'KB')


for path in sorted(src.glob('*.webp')):
    im = Image.open(path)
    if path.stem.startswith('crew-'): save(im.resize((1152, 444), Image.LANCZOS), path.stem)
    elif path.stem != 'devices': save(im, path.stem)

sheet = Image.open(src / 'devices.webp')
for name, (x, y, w, h) in json.loads((src / 'boxes.json').read_text())['devices'].items():
    part = sheet.crop((x, y, x + w, y + h))
    part.thumbnail((300, 300), Image.LANCZOS)
    save(part, {'lever': 'knob', 'pull': 'rope'}.get(name, name))

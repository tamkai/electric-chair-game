"""Codex で描いた元絵を、ゲームで使う大きさにそろえて onboro/img/ に置く。
使い方: python3 onboro/tools/prepare_art.py <元絵のフォルダ>
乗組員は、絵のかたまりで4ポーズに分け、足元と大きさをそろえた1枚（4コマ）にする。"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, label

src, out = Path(sys.argv[1]), Path(__file__).parent.parent / 'img'
out.mkdir(exist_ok=True)
CELL = (300, 440)


def split(im, count, boxes=False):
    """絵のかたまりで分ける。しずくなどの小さなかたまりは、いちばん近い大きなかたまりに含める。左から順に返す。"""
    a = np.array(im)
    marks, n = label(a[..., 3] > 40)
    sizes = np.bincount(marks.ravel())
    sizes[0] = 0
    big = np.argsort(sizes)[::-1][:count]
    if sizes[big[-1]] < sizes[big[0]] / 8: raise SystemExit(f'{count}個に分けられません {sizes[big]}')
    near = distance_transform_edt(~np.isin(marks, big), return_distances=False, return_indices=True)
    owner = marks[near[0], near[1]]
    parts = []
    for i in big:
        part = a.copy()
        part[owner != i] = 0
        part = Image.fromarray(part)
        parts.append((solid(part).getbbox(), part))
    if boxes: return parts
    return [part.crop(box) for box, part in sorted(parts, key=lambda x: x[0][0])]


def solid(im): return im.getchannel('A').point(lambda a: 255 if a > 40 else 0)


def crew(path):
    im = Image.open(path).convert('RGBA')
    poses = split(im, 4)
    scale = min(CELL[1] / max(p.height for p in poses), CELL[0] / max(p.width for p in poses))
    sheet = Image.new('RGBA', (CELL[0] * 4, CELL[1]))
    for i, p in enumerate(poses):
        p = p.resize((round(p.width * scale), round(p.height * scale)), Image.LANCZOS)
        sheet.paste(p, (CELL[0] * i + (CELL[0] - p.width) // 2, CELL[1] - p.height))
    sheet.save(out / path.name, quality=84, method=6)


def devices(path):
    parts = split(Image.open(path).convert('RGBA'), 6, boxes=True)
    parts.sort(key=lambda x: (x[0][1] > 480, x[0][0]))
    for name, (box, part) in zip(['valve', 'knob', 'pump', 'rope', 'toggle', 'hole'], parts):
        part = part.crop(box)
        part.thumbnail((300, 300), Image.LANCZOS)
        part.save(out / f'{name}.webp', quality=84, method=6)
        print(name, part.size)


for path in sorted(src.glob('*.webp')):
    if path.stem.startswith('crew-'): crew(path)
    elif path.stem == 'devices': devices(path); continue
    else:
        im = Image.open(path)
        im.save(out / path.name, quality=80, method=6)
    print(path.name, (out / path.name).stat().st_size // 1024, 'KB')

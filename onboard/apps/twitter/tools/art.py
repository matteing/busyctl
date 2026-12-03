"""Generate the bird panel, launcher icons and native floating favorites loop."""
from itertools import groupby
from pathlib import Path
import math
import struct
import zlib

src = Path(__file__).resolve().parents[1] / "src"
bird = (
    ".........###...",
    "........#####.#",
    ".#......######.",
    ".###....#####.#",
    ".######.######.",
    "..###########..",
    ".############..",
    "..##########...",
    "...#########...",
    "..#########....",
    "....######.....",
    "..#######......",
    "######.........",
)

def chunk(tag, data):
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data))

def png(path, rows, mode=6):
    header = struct.pack(">IIBBBBB", len(rows[0]), len(rows), 8, mode, 0, 0, 0)
    data = b"".join(b"\0" + bytes(v for pixel in row for v in pixel) for row in rows)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(data)) + chunk(b"IEND", b""))

def mix(low, high, amount):
    amount = min(1, max(0, amount))
    return tuple(round(a + (b - a) * amount) for a, b in zip(low, high))

def bird_pixel(x, y):
    return 0 <= y < len(bird) and 0 <= x < len(bird[y]) and bird[y][x] == "#"

panel = []
for y in range(16):
    row = []
    for x in range(72):
        # Cyan light from the badge falls off into ink behind the numerals.
        glow = math.exp(-x / 31) * (1 - y / 23)
        color = mix((8, 22, 59), (29, 161, 236), glow)
        rim = max(0, 1 - abs(68 - x) / 20) * (y / 15)**2
        color = mix(color, (46, 86, 157), rim)
        if x < 17 and (x, y) not in ((0, 0), (16, 0), (0, 15), (16, 15)):
            color = mix((70, 203, 255), (5, 93, 189), y / 15)
            if y == 0:
                color = (145, 229, 255)
            if bird_pixel(x - 1, y - 2):
                color = (10, 104, 177)
            if bird_pixel(x - 1, y - 1):
                color = mix((255, 255, 255), (196, 237, 255), y / 15)
        row.append((*color, 255))
    panel.append(row)
png(src / "images/sky.png", panel)

up = ("..#..", ".###.", "#.#.#", "..#..", "..#..")
for name, pattern, color in (
    ("up", up, (104, 255, 176)),
    ("down", up[::-1], (255, 143, 127)),
    ("steady", (".....", ".....", ".###.", ".....", "....."), (143, 202, 235)),
    ("unknown", (".....",) * 5, (0, 0, 0)),
):
    png(src / f"images/{name}.png", [
        [(*color, 255 if mark == "#" else 0) for mark in line] for line in pattern
    ])
for size, side in ((8, "front"), (11, "back")):
    rows = []
    for y in range(size):
        row = []
        for x in range(size):
            filled = bird[y * 13 // size][x * 15 // size] == "#"
            alpha = 255 if filled else 0
            row.append((49, 183, 255, alpha) if side == "front" else (255, alpha))
        rows.append(row)
    png(src / f"appmeta/icon_{side}_{size}x{size}.png", rows, 6 if side == "front" else 4)

def frame(tick):
    pixels = [[(0, 0, 0, 0)] * 13 for _ in range(16)]
    for lane, phase, pattern in ((1, 0, ("...#...", "...#...", "..###..", "#######", ".#####.", "..#.#..", ".#...#.")),
                                 (8, 16, ("..#..", ".###.", "#####", ".#.#."))):
        step = (tick + phase) % 32
        top = 16 - step * 22 // 32
        left = lane + round(math.sin(step * math.tau / 32))
        for y, pattern in enumerate(pattern):
            for x, mark in enumerate(pattern):
                if mark == "#" and 0 <= top+y < 16 and left+x < 13:
                    pixels[top+y][left+x] = (*mix((255, 247, 159), (255, 149, 37), y / (len(pattern) - 1)), 255)
    data = bytearray()
    for color, group in groupby(pixel for row in pixels for pixel in row):
        data.extend((255, *color))
        remaining = sum(1 for _ in group) - 1
        while remaining:
            run = min(62, remaining)
            data.append(0xc0 + run - 1)
            remaining -= run
    return struct.pack("<BHH", 0x12, 0, len(data)) + data

frames = [frame(tick) for tick in range(32)]
fmt = "<8s4B2H2B4I"
section = struct.pack("<III", 0, 31, struct.calcsize(fmt) + 20) + b"default\0"
payload = b"".join(frames)
header = struct.pack(fmt, b"bicycle1", 0, 13, 16, 2, 0, max(map(len, frames))-5, 12, 0,
                     len(section), len(payload), 1, len(frames))
(src / "animations/favorites.anim").write_bytes(header + section + payload)

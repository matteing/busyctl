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

panel = []
for y in range(16):
    row = []
    for x in range(72):
        light = max(0, 1 - x / 75 - y / 28)
        pixel = (4 + int(9 * light), 14 + int(60 * light), 36 + int(82 * light), 255)
        if 1 <= y < 14 and 1 <= x < 16 and bird[y-1][x-1] == "#":
            pixel = (116 - y * 6, 225 - y * 3, 255, 255)
        row.append(pixel)
    panel.append(row)
png(src / "images/sky.png", panel)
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
    for lane, phase in ((2, 0), (8, 13)):
        step = (tick + phase) % 32
        top = 16 - step * 22 // 32
        left = lane + round(math.sin(step * math.tau / 32))
        for y, pattern in enumerate(("..#..", "..#..", "#####", ".###.", ".#.#.")):
            for x, mark in enumerate(pattern):
                if mark == "#" and 0 <= top+y < 16 and left+x < 13:
                    pixels[top+y][left+x] = (255, 195 if y < 3 else 148, 52, 255)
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

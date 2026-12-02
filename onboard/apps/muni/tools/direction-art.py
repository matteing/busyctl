"""Build the Muni icons and shaded route discs."""
from pathlib import Path
import struct
import zlib

src = Path(__file__).resolve().parents[1] / "src"

def chunk(key, data):
    return struct.pack(">I",len(data))+key+data+struct.pack(">I",zlib.crc32(key+data))


def write_png(path, pixels, grayscale=False):
    rows = b"".join(b"\0"+bytes(v for pixel in row for v in pixel) for row in pixels)
    hdr = struct.pack(">IIBBBBB",len(pixels[0]),len(pixels),8,4 if grayscale else 6,0,0,0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",hdr)+chunk(b"IDAT",zlib.compress(rows))+chunk(b"IEND",b""))


def tinted(color, intensity):
    return tuple(min(255,round(v*intensity)) for v in color)+(255,)


# A 5×5 type cell sits inside a 7×7 badge. Narrow glyphs have one
# extra column of side bearing on each side inside that cell.
lines = {
    "j": ((169, 102, 20), ("01110", "00010", "00010", "01010", "00100")),
    "k": ((67, 124, 147), ("01010", "01100", "01000", "01100", "01010")),
    "l": ((148, 45, 131), ("01000", "01000", "01000", "01000", "01110")),
    "m": ((0, 133, 71), ("10001", "11011", "10101", "10001", "10001")),
    "n": ((0, 91, 149), ("10001", "11001", "10101", "10011", "10001")),
    "t": ((191, 43, 69), ("01110", "00100", "00100", "00100", "00100")),
}
for line, (base, glyph) in lines.items():
    ink_pixels = {(x + 1, y + 1) for y, row in enumerate(glyph)
                  for x, bit in enumerate(row) if bit == "1"}
    xs, ys = zip(*ink_pixels)
    assert min(xs) == 6 - max(xs) and min(ys) == 6 - max(ys), line
    pixels = []
    for y in range(7):
        row = []
        for x in range(7):
            if (x, y) in ink_pixels:
                color = (250, 252, 248, 255)
            elif x in (0, 6) and y in (0, 6):
                color = (0, 0, 0, 0)
            else:
                color = tinted(base, 1.13 - .26 * y / 6)
            row.append(color)
        pixels.append(row)
    write_png(src / "images" / (line + "-badge.png"), pixels)

train=("..aaaa..",".abbbba.",".accdda.",".accdda.",".abbbba.",".aebbea.","..aaaa..",".a....a.")
ink={".":(0,0,0,0),"a":(37,103,112,255),"b":(74,184,175,255),"c":(201,249,235,255),"d":(155,223,225,255),"e":(255,212,125,255)}
write_png(src/"appmeta/icon_front_8x8.png",[[ink[c] for c in row] for row in train])
rear=("...#####...","..#######..","..#..#..#..","..#..#..#..","..#######..","..#######..","..#.#.#.#..","...#####...","...#...#...","..#######..",".#.......#.")
write_png(src/"appmeta/icon_back_11x11.png", [[(255,255) if c=="#" else (0,0) for c in row] for row in rear], True)

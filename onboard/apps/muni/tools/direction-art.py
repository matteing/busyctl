"""Build the Muni icons, route discs and native departure fade."""
from pathlib import Path
import struct
import zlib

src = Path(__file__).resolve().parents[1] / "src"
(src / "animations").mkdir(exist_ok=True)
def chunk(key, data):
    return struct.pack(">I",len(data))+key+data+struct.pack(">I",zlib.crc32(key+data))


def write_png(path, pixels, grayscale=False):
    rows = b"".join(b"\0"+bytes(v for pixel in row for v in pixel) for row in pixels)
    hdr = struct.pack(">IIBBBBB",len(pixels[0]),len(pixels),8,4 if grayscale else 6,0,0,0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",hdr)+chunk(b"IDAT",zlib.compress(rows))+chunk(b"IEND",b""))


def tinted(color, intensity):
    return tuple(min(255,round(v*intensity)) for v in color)+(255,)


# Fade in only the arrivals, leaving the selected direction steady.
width, height = 38, 16
frames = []
for alpha in (200, 151, 100, 58, 26, 7, 0):
    raw = bytes((0, 0, 0, alpha)) * width * height
    frames.append(struct.pack("<BHH", 0x10, 0, len(raw)) + raw)
payload = b"".join(frames)
fmt = "<8s4B2H2B4I"
section = struct.pack("<III", 0, len(frames)-1, struct.calcsize(fmt)+20) + b"default\0"
header = struct.pack(fmt, b"bicycle1", 0, width, height, 2, 0, width*height*4, 24, 0,
                     len(section), len(payload), 1, len(frames))
(src/"animations/fade.anim").write_bytes(header + section + payload)

# Rounded enamel line discs. The wider N leaves negative space at 1× scale.
lines = {
    "j": ((169,102,20),("011","001","001","101","010")),
    "k": ((67,124,147),("101","110","100","110","101")),
    "l": ((148,45,131),("100","100","100","100","111")),
    "m": ((0,133,71),("10001","11011","10101","10001","10001")),
    "n": ((0,91,149),("1001","1101","1011","1001","1001")),
    "t": ((191,43,69),("11111","00100","00100","00100","00100")),
}
for line,(base,letter) in lines.items():
    pixels=[]
    for y in range(7):
        row=[]
        for x in range(7):
            col=tinted(base,1.24-.46*y/6) if (x-3)**2+(y-3)**2<=11 else (0,0,0,0)
            gx=x-(7-len(letter[0]))//2
            if 1<=y<=5 and 0<=gx<len(letter[0]) and letter[y-1][gx]=="1":
                col=(250,252,248,255)
            row.append(col)
        pixels.append(row)
    write_png(src/"images"/(line+"-badge.png"),pixels)

train=("..aaaa..",".abbbba.",".accdda.",".accdda.",".abbbba.",".aebbea.","..aaaa..",".a....a.")
ink={".":(0,0,0,0),"a":(37,103,112,255),"b":(74,184,175,255),"c":(201,249,235,255),"d":(155,223,225,255),"e":(255,212,125,255)}
write_png(src/"appmeta/icon_front_8x8.png",[[ink[c] for c in row] for row in train])
rear=("...#####...","..#######..","..#..#..#..","..#..#..#..","..#######..","..#######..","..#.#.#.#..","...#####...","...#...#...","..#######..",".#.......#.")
write_png(src/"appmeta/icon_back_11x11.png", [[(255,255) if c=="#" else (0,0) for c in row] for row in rear], True)

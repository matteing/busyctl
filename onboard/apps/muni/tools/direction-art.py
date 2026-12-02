"""Build the Muni launcher icons. Route badges use the original CLI artwork."""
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


train=("..aaaa..",".abbbba.",".accdda.",".accdda.",".abbbba.",".aebbea.","..aaaa..",".a....a.")
ink={".":(0,0,0,0),"a":(37,103,112,255),"b":(74,184,175,255),"c":(201,249,235,255),"d":(155,223,225,255),"e":(255,212,125,255)}
write_png(src/"appmeta/icon_front_8x8.png",[[ink[c] for c in row] for row in train])
rear=("...#####...","..#######..","..#..#..#..","..#..#..#..","..#######..","..#######..","..#.#.#.#..","...#####...","...#...#...","..#######..",".#.......#.")
write_png(src/"appmeta/icon_back_11x11.png", [[(255,255) if c=="#" else (0,0) for c in row] for row in rear], True)

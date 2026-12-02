"""Build the 72×16 commute artwork and firmware-native train transitions."""
from pathlib import Path
from math import exp
import struct
import zlib

src = Path(__file__).resolve().parents[1] / "src"
(src / "animations").mkdir(exist_ok=True)
width, height = 72, 16
glyphs = {"W":("10101","10101","10101","10101","01010"),
          "O":("0110","1001","1001","1001","0110"), "R":("1110","1001","1110","1010","1001"),
          "K":("1001","1010","1100","1010","1001"), "H":("1001","1001","1111","1001","1001"),
          "M":("10001","11011","10101","10001","10001"), "E":("1111","1000","1110","1000","1111")}


def chunk(key, data):
    return struct.pack(">I",len(data))+key+data+struct.pack(">I",zlib.crc32(key+data))


def write_png(path, pixels, grayscale=False):
    rows = b"".join(b"\0"+bytes(v for pixel in row for v in pixel) for row in pixels)
    hdr = struct.pack(">IIBBBBB",len(pixels[0]),len(pixels),8,4 if grayscale else 6,0,0,0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",hdr)+chunk(b"IDAT",zlib.compress(rows))+chunk(b"IEND",b""))


def tinted(color, intensity):
    return tuple(min(255,round(v*intensity)) for v in color)+(255,)


def write_scene(direction, hue, accent):
    home = direction == "home"
    def pixel(x,y):
        glow=exp(-((x-5)/27)**2-((y%8-2)/7)**2)
        level=.10+.24*glow+.12*(1-x/width)
        if x>=54 and not (x in (54,71) and y%8 in (0,7)):
            level+=.16+.09*(1-y%8/7)
        if y%8==0:level+=.11
        if y%8==7:level-=.07
        # Ground the line disc with a soft, one-pixel offset shadow.
        level*=1-.68*exp(-((x-6)/4)**2-((y%8-5)/2.5)**2)
        return tinted(hue,level)
    board=[[pixel(x,y) for x in range(width)] for y in range(height)]
    write_png(src/"images"/(direction+"-board.png"),board)
    # A single leg gets a continuous panel around its centered text.
    single=[]
    for y in range(height):
        row=[]
        for x in range(width):
            glow=exp(-((x-5)/24)**2-((y-6)/7)**2)
            level=.10+.45*glow+.07*(1-y/15)
            if 54<=x<=71 and 2<=y<=13 and not (x in (54,71) and y in (2,13)):
                level+=.19+.13*(1-y/15)
            level*=1-.60*exp(-((x-6)/4)**2-((y-10)/2.8)**2)
            color=tinted(hue,level)
            if y==14 and 11<=x<=50:color=tinted(hue,.16+.23*(1-(x-11)/39))
            if y==14 and x in (11,50):color=tinted(accent,.58 if x==(11 if home else 50) else .28)
            row.append(color)
        single.append(row)
    write_png(src/"images"/(direction+"-single.png"),single)
    frames=[]
    for i in range(20):
        sky=[[tinted(hue,.16+.48*y/15+.2*exp(-((x-51)/16)**2)) for x in range(width)] for y in range(height)]
        # Bay skyline, lit windows, platform shadow and a moving light-rail car.
        for x in range(width):
            roof=11-(2,0,3,5,1,6,3,0,7,2,4,1)[(x//4)%12]
            for y in range(roof,14):
                sky[y][x]=tinted(accent,.43) if x%4==1 and y%3==0 else tinted(hue,.14)
            sky[14][x]=tinted(accent,.42)
        pos=round(-20+88*i/16)
        if home: pos=52-pos
        for j in range(18):
            x=pos+j
            if 0<=x<width:
                for y in range(9,14):
                    if y==9 and j in (0,17):continue
                    sky[y][x]=tinted(accent,.93 if y==9 else .68 if y==12 else .28)
                    if y in (10,11) and 1<=j<=16 and j%4: sky[y][x]=(217,245,249,255)
        x=2
        for letter in direction.upper():
            shape=glyphs[letter]
            for y,row in enumerate(shape):
                for col,bit in enumerate(row):
                    if bit=="1":sky[2+y][x+col]=(244,248,255,255)
            x+=len(shape[0])+1
        alpha=round(255*min(1,(20-i-1)/5))
        raw=bytes(v for row in sky for r,g,b,_ in row for v in (b,g,r,alpha))
        frames.append(struct.pack("<BHH",0x10,0,len(raw))+raw)
    payload=b"".join(frames)
    header="<8s4B2H2B4I"
    section=struct.pack("<III",0,len(frames)-1,struct.calcsize(header)+20)+b"default\0"
    (src/"animations"/(direction+".anim")).write_bytes(struct.pack(header,b"bicycle1",0,width,height,2,0,width*height*4,20,0,len(section),len(payload),1,len(frames))+section+payload)


write_scene("work",(32,141,154),(244,187,95))
write_scene("home",(119,67,158),(242,147,171))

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

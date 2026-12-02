"""Build native playing and paused sections from the CLI renderer’s 90-frame loop."""
from itertools import groupby
from pathlib import Path
import json
import struct

src = Path(__file__).resolve().parents[1] / "src"
heights = json.loads((src / "fallback.json").read_text())["heights"]
width, height, fps = 55, 14, 15
count = len(heights) // width
header_format = "<8s4B2H2B4I"


def encode_frame(columns):
    # Transparent body pixels reveal the album's static color gradient. The
    # translucent white crest and opaque black sky move with the native player.
    colors = []
    for y in range(height):
        for level in columns:
            top = height - (ord(level) - ord("A"))
            colors.append((0, 0, 0, 255) if y < top else
                          (255, 255, 255, 150) if y == top else (0, 0, 0, 0))
    data = bytearray()
    for color, pixels in groupby(colors):
        length = sum(1 for _ in pixels)
        data.extend((255, *color))  # QOI RGBA literal
        remaining = length - 1
        while remaining:
            run = min(remaining, 62)
            data.append(0xc0 + run - 1)
            remaining -= run
    return struct.pack("<BHH", 0x12, 0, len(data)) + data


cycle = [encode_frame(heights[i:i+width]) for i in range(0, len(heights), width)]
# A section may start at any frame and still loop through all 90 frames.
frames = cycle + cycle[:-1]
sections = [("default", 0, len(frames)-1)]
for i in range(count):
    sections.extend([(f"play{i}", i, i+count-1), (f"hold{i}", i, i)])
section_size = sum(13 + len(name) for name, _, _ in sections)
offsets = []
offset = struct.calcsize(header_format) + section_size
for frame in frames:
    offsets.append(offset)
    offset += len(frame)
table = b"".join(struct.pack("<III", start, end, offsets[start]) + name.encode() + b"\0"
                 for name, start, end in sections)
payload = b"".join(frames)
header = struct.pack(header_format, b"bicycle1", 0, width, height, 2, 0,
                     max(map(len, cycle))-5, fps, 0, len(table), len(payload), len(sections), len(frames))
(src / "animations/spectrum.anim").write_bytes(header + table + payload)

"""Build the bundled BUSY Bar animation. Transparent bars reveal the live album palette."""
from pathlib import Path
import json
import struct

src = Path(__file__).resolve().parents[1] / "src"
heights = json.loads((src / "fallback.json").read_text())["heights"]
width, height, fps = 55, 7, 15
count = len(heights) // width
frames = bytearray()
for frame in range(count):
    pixels = bytearray()
    for y in range(height):
        for x in range(width):
            level = (ord(heights[frame * width + x]) - ord("A") + 1) // 2
            alpha = 255 if y < height - level else 0
            pixels.extend((0, 0, 0, alpha))
    # Full coverage, uncompressed BGRA. Every frame decodes independently.
    frames.extend(struct.pack("<BHH", 0x10, 0, len(pixels)))
    frames.extend(pixels)

header_format = "<8s4B2H2B4I"
section_name = b"default\0"
section_size = 12 + len(section_name)
section = struct.pack("<III", 0, count - 1, struct.calcsize(header_format) + section_size) + section_name
header = struct.pack(header_format, b"bicycle1", 0, width, height, 2, 0,
                     width * height * 4, fps, 0, section_size, len(frames), 1, count)
(src / "animations/spectrum.anim").write_bytes(header + section + frames)

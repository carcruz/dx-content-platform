#!/usr/bin/env python3
"""Generates the seed fixture files referenced by content.json (spec S04).

Original, synthetic artwork: one abstract PNG per featured image and a minimal,
valid one-page PDF per supporting document. Standard library only, deterministic
output, every file well under 100 KB. Re-run after changing content.json:

    python3 cms/scripts/seed/generate_files.py
"""

import json
import math
import struct
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
WIDTH, HEIGHT = 480, 270

# One accent colour per category, so listings look distinct.
PALETTE = {
    "Research": (0, 112, 115),
    "News": (52, 101, 164),
    "Events": (196, 99, 30),
    "Policy": (102, 64, 140),
    "Guidance": (46, 125, 50),
    "Reports": (170, 50, 60),
}


def png(path: Path, rgb: tuple[int, int, int], seed: int) -> None:
    """Writes a soft diagonal gradient with concentric rings."""
    r0, g0, b0 = rgb
    cx, cy = WIDTH * (0.3 + 0.1 * (seed % 5)), HEIGHT * 0.5
    rows = bytearray()
    for y in range(HEIGHT):
        rows.append(0)  # filter type: none
        for x in range(WIDTH):
            t = (x + y) / (WIDTH + HEIGHT)
            ring = 0.5 + 0.5 * math.cos(math.hypot(x - cx, y - cy) / (9 + seed % 4))
            k = 0.55 + 0.35 * t + 0.1 * ring
            rows += bytes(min(255, int(c * k + 255 * (1 - k) * 0.6)) for c in (r0, g0, b0))

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", header)
        + chunk(b"IDAT", zlib.compress(bytes(rows), 9))
        + chunk(b"IEND", b"")
    )


def pdf(path: Path, title: str, owner: str) -> None:
    """Writes a one-page PDF 1.4 with a title and two lines of text."""

    def esc(s: str) -> str:
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    text = (
        "BT /F1 18 Tf 72 740 Td (" + esc(title) + ") Tj ET\n"
        "BT /F1 11 Tf 72 712 Td (Supporting document - sample content for the Knowledge Hub.) Tj ET\n"
        "BT /F1 11 Tf 72 694 Td (Content owner: " + esc(owner) + ") Tj ET\n"
    ).encode("latin-1", "replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
        b"/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length " + str(len(text)).encode() + b" >>\nstream\n" + text + b"endstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n"
    ).encode()
    path.write_bytes(bytes(out))


def main() -> None:
    data = json.loads((HERE / "content.json").read_text())
    for n, item in enumerate(data["items"]):
        if item["featuredImage"]:
            target = HERE / "files" / item["featuredImage"]["file"]
            target.parent.mkdir(parents=True, exist_ok=True)
            png(target, PALETTE[item["category"]], n)
            print(f"{target.relative_to(HERE)}: {target.stat().st_size} bytes")
        if item["supportingDocument"]:
            target = HERE / "files" / item["supportingDocument"]["file"]
            target.parent.mkdir(parents=True, exist_ok=True)
            pdf(target, item["title"], item["contentOwner"])
            print(f"{target.relative_to(HERE)}: {target.stat().st_size} bytes")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Generates the seed fixture files referenced by content.json (spec S04).

Original, synthetic artwork: one category drawing per featured image (and its alt
text in content.json) and a minimal, valid one-page PDF per supporting document.
Standard library only, deterministic output, every file well under 100 KB. Re-run
after changing content.json:

    python3 cms/scripts/seed/generate_files.py
"""

import json
import math
import random
import struct
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent

# The drawing is designed on a 160 x 84 grid and drawn at 6x (960 x 504, about the
# 1200:630 shape the cards use). One colour and one motif per category (decision D35);
# the same motifs, without the per-item variation, are the frontend's placeholders.
UNIT = 6
WIDTH, HEIGHT = 160 * UNIT, 84 * UNIT

CATEGORIES = {
    #            colour            what the drawing shows (used in the alt text)
    "Reports": ((0, 123, 83), "a green bar chart"),
    "Research": ((59, 111, 182), "blue gel electrophoresis lanes"),
    "Policy": ((115, 69, 149), "purple ruled lines, like the clauses of a document"),
    "Guidance": ((195, 84, 0), "an orange route between two points"),
    "Events": ((10, 126, 126), "a teal calendar of dots with one day marked"),
    "News": ((168, 33, 60), "a red front page with a headline and columns"),
}


def alt_text(category: str) -> str:
    return f"Illustration for {category}: {CATEGORIES[category][1]}"


class Canvas:
    """A tiny RGB rasteriser: rectangles and discs in grid units, written as PNG."""

    def __init__(self, ground: tuple[int, int, int]) -> None:
        self.px = bytearray(bytes(ground) * (WIDTH * HEIGHT))

    def rect(self, x: float, y: float, w: float, h: float, rgb: tuple[int, int, int]) -> None:
        x0, y0 = max(0, int(x * UNIT)), max(0, int(y * UNIT))
        x1, y1 = min(WIDTH, int((x + w) * UNIT)), min(HEIGHT, int((y + h) * UNIT))
        row = bytes(rgb) * (x1 - x0)
        for yy in range(y0, y1):
            i = (yy * WIDTH + x0) * 3
            self.px[i : i + len(row)] = row

    def disc(self, cx: float, cy: float, r: float, rgb: tuple[int, int, int]) -> None:
        cx, cy, r = cx * UNIT, cy * UNIT, r * UNIT
        for yy in range(max(0, int(cy - r)), min(HEIGHT, int(cy + r) + 1)):
            dx = math.sqrt(max(0.0, r * r - (yy - cy) ** 2))
            x0, x1 = max(0, int(cx - dx)), min(WIDTH, int(cx + dx) + 1)
            i = (yy * WIDTH + x0) * 3
            self.px[i : i + (x1 - x0) * 3] = bytes(rgb) * (x1 - x0)

    def stroke(self, points: list[tuple[float, float]], width: float, rgb) -> None:
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            steps = max(1, int(math.hypot(bx - ax, by - ay) * 2))
            for k in range(steps + 1):
                t = k / steps
                self.disc(ax + (bx - ax) * t, ay + (by - ay) * t, width / 2, rgb)

    def save(self, path: Path) -> None:
        raw = bytearray()
        for y in range(HEIGHT):
            raw.append(0)  # filter type: none
            raw += self.px[y * WIDTH * 3 : (y + 1) * WIDTH * 3]

        def chunk(kind: bytes, data: bytes) -> bytes:
            body = kind + data
            return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

        header = struct.pack(">IIBBBBB", WIDTH, HEIGHT, 8, 2, 0, 0, 0)
        path.write_bytes(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
            + chunk(b"IEND", b"")
        )


def tint(rgb: tuple[int, int, int], amount: float) -> tuple[int, int, int]:
    """The colour mixed with white: amount 1 is the colour, 0 is white."""
    return tuple(int(255 - (255 - c) * amount) for c in rgb)  # type: ignore[return-value]


def png(path: Path, category: str, seed: int) -> None:
    """Draws the category's motif, varied a little per item so cards differ."""
    colour = CATEGORIES[category][0]
    soft = tint(colour, 0.45)
    rnd = random.Random(seed)
    c = Canvas(tint(colour, 0.12))
    if category == "Reports":
        for i in range(5):
            h = rnd.randint(18, 58)
            c.rect(28 + i * 22, 72 - h, 14, h, colour if i != 3 else soft)
        c.rect(22, 72, 116, 1.5, colour)
    elif category == "Research":
        for i in range(4):
            x = 34 + i * 31
            c.rect(x - 1, 10, 2, 64, soft)
            for _ in range(rnd.randint(2, 3)):
                c.rect(x - 9, rnd.randint(14, 68), 18, 3.5, colour)
    elif category == "Policy":
        c.rect(28, 14, 104, 7, colour)
        for i in range(5):
            c.rect(28, 30 + i * 9, rnd.randint(60, 100), 3, soft if i % 2 else colour)
    elif category == "Guidance":
        y0, y1 = rnd.randint(58, 70), rnd.randint(14, 26)
        pts = []
        for k in range(41):
            t = k / 40
            # a smooth S between the two ends (cubic Bezier with level handles)
            x = (1 - t) ** 3 * 22 + 3 * (1 - t) ** 2 * t * 80 + 3 * (1 - t) * t**2 * 80 + t**3 * 138
            y = (1 - t) ** 3 * y0 + 3 * (1 - t) ** 2 * t * y0 + 3 * (1 - t) * t**2 * y1 + t**3 * y1
            pts.append((x, y))
        c.stroke(pts, 4, colour)
        c.disc(22, y0, 6, colour)
        c.disc(138, y1, 6, colour)
    elif category == "Events":
        marked = (rnd.randint(0, 6), rnd.randint(0, 2))
        for i in range(7):
            for j in range(3):
                big = (i, j) == marked
                c.disc(30 + i * 17, 24 + j * 17, 7 if big else 3.5, colour if big else soft)
    elif category == "News":
        c.rect(24, 12, 112, 9, colour)
        for i in range(5):
            c.rect(24, 30 + i * 8, rnd.randint(36, 50), 3, soft)
        c.rect(84, 30, 52, 36, colour)
    c.save(path)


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
            png(target, item["category"], n)
            item["featuredImage"]["alt"] = alt_text(item["category"])
            print(f"{target.relative_to(HERE)}: {target.stat().st_size} bytes")
        if item["supportingDocument"]:
            target = HERE / "files" / item["supportingDocument"]["file"]
            target.parent.mkdir(parents=True, exist_ok=True)
            pdf(target, item["title"], item["contentOwner"])
            print(f"{target.relative_to(HERE)}: {target.stat().st_size} bytes")
    # Keeps each image's alt text in step with its drawing. The frontend mock reads a copy.
    text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    (HERE / "content.json").write_text(text)
    (HERE.parents[2] / "frontend/lib/mock/seed.json").write_text(text)


if __name__ == "__main__":
    main()

"""Before/after comparison boards for the design log (docs/design/).

Each row is a list of (image, label); images in a row sit side by side, rows stack. Labels are drawn above each
image. Usage:

    python3 scripts/design/compare.py out.png "Title" \
        "before.jpg=改版前 · 列表" "after.jpg=改版后 · 列表" -- "before2.jpg=改版前 · 详情" "after2.jpg=改版后 · 详情"

"--" starts a new row. Screenshots that show other sites' pictures stay in research/design-preview/ (private).
"""
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"
BG, INK, GAP = (241, 241, 243), (17, 17, 20), 24


def labeled(path, label, font):
    im = Image.open(path).convert("RGB")
    out = Image.new("RGB", (im.width, im.height + 44), "white")
    out.paste(im, (0, 44))
    ImageDraw.Draw(out).text((14, 10), label, fill=INK, font=font)
    return out


def main(out, title, items):
    font, big = ImageFont.truetype(FONT, 20), ImageFont.truetype(FONT, 26)
    rows, row = [], []
    for it in items:
        if it == "--":
            rows.append(row); row = []
        else:
            path, label = it.split("=", 1)
            row.append(labeled(path, label, font))
    rows.append(row)
    rows = [r for r in rows if r]
    width = max(sum(i.width for i in r) + GAP * (len(r) - 1) for r in rows) + 2 * GAP
    height = sum(max(i.height for i in r) for r in rows) + GAP * (len(rows) + 1) + 50
    board = Image.new("RGB", (width, height), BG)
    ImageDraw.Draw(board).text((GAP, 14), title, fill=INK, font=big)
    y = 50 + GAP
    for r in rows:
        x = GAP
        for i in r:
            board.paste(i, (x, y)); x += i.width + GAP
        y += max(i.height for i in r) + GAP
    board.save(out)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3:])

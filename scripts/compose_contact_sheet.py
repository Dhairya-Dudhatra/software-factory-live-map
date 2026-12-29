#!/usr/bin/env python3
"""Compose per-person PASS/FAIL contact sheet from eye-level and overhead crops."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

def load_font(size):
    for path in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()

def main():
    if len(sys.argv) < 3:
        print("Usage: compose_contact_sheet.py <report.json> <output.png>", file=sys.stderr)
        sys.exit(2)
    report_path = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    report = json.loads(report_path.read_text(encoding="utf-8"))
    crops_dir = report_path.parent / "crops"

    chars = report.get("characters", [])
    if not chars:
        print("No characters in report", file=sys.stderr)
        sys.exit(1)

    cell_w, cell_h = 400, 250
    header_h = 44
    pad = 12
    cols = 2  # Eye-level + Overhead
    banner_h = 64

    # 2 characters side by side per mega-row (6 rows x 2 chars = 12 chars) for compact readable sheet
    per_row = 2
    pair_w = cell_w * 2 + pad
    pair_h = header_h + cell_h + pad
    total_w = per_row * pair_w + (per_row + 1) * pad
    num_rows = (len(chars) + per_row - 1) // per_row
    total_h = banner_h + num_rows * pair_h + pad

    canvas = Image.new("RGB", (total_w, total_h), (244, 241, 234))
    draw = ImageDraw.Draw(canvas)
    f_title = load_font(22)
    f_head = load_font(15)
    f_sub = load_font(12)

    overall_pass = report.get("pass", False)
    banner_bg = (31, 107, 68) if overall_pass else (168, 42, 42)
    draw.rectangle([0, 0, total_w, banner_h], fill=banner_bg)
    pass_cnt = sum(1 for c in chars if c.get("pass"))
    title = f"Live Bot Map Scene Verification ({report.get('version', 'unknown')}) — {'PASS' if overall_pass else 'FAIL'}  |  Characters: {pass_cnt}/{len(chars)} PASS  |  Errors: {report.get('totalErrors', 0)}"
    draw.text((16, 18), title, fill=(255, 255, 255), font=f_title)

    for idx, ch in enumerate(chars):
        r = idx // per_row
        c_idx = idx % per_row
        x0 = pad + c_idx * (pair_w + pad)
        y0 = banner_h + pad + r * pair_h

        ok = ch.get("pass", False)
        hdr_color = (34, 120, 74) if ok else (182, 45, 45)
        draw.rectangle([x0, y0, x0 + pair_w, y0 + header_h], fill=hdr_color)
        status = "PASS" if ok else "FAIL"
        label = f"{ch.get('label', ch['id'])} ({ch['id']}) — {status}"
        draw.text((x0 + 10, y0 + 5), label, fill=(255, 255, 255), font=f_head)
        reasons = "; ".join(ch.get("failures", [])[:3]) if not ok else "All checks passed"
        if len(reasons) > 95:
            reasons = reasons[:92] + "..."
        draw.text((x0 + 10, y0 + 25), reasons, fill=(245, 245, 245), font=f_sub)

        for j, kind in enumerate(("eye", "top")):
            img_path = crops_dir / f"{kind}-{ch['id']}.png"
            ix = x0 + j * (cell_w + pad)
            iy = y0 + header_h
            if img_path.exists():
                im = Image.open(img_path).convert("RGB")
                # Center-crop/resize to cell_w x cell_h preserving aspect
                im.thumbnail((cell_w, cell_h), Image.Resampling.LANCZOS)
                bg = Image.new("RGB", (cell_w, cell_h), (230, 226, 218))
                bg.paste(im, ((cell_w - im.width) // 2, (cell_h - im.height) // 2))
                canvas.paste(bg, (ix, iy))
            else:
                draw.rectangle([ix, iy, ix + cell_w, iy + cell_h], fill=(210, 205, 198))
                draw.text((ix + 20, iy + cell_h // 2), f"Missing {kind}", fill=(90, 90, 90), font=f_head)
            # Corner tag
            tag = "EYE-LEVEL" if kind == "eye" else "OVERHEAD"
            draw.rectangle([ix + 4, iy + 4, ix + 86, iy + 22], fill=(20, 24, 28))
            draw.text((ix + 8, iy + 6), tag, fill=(255, 255, 255), font=f_sub)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, optimize=True)
    print(f"[contact-sheet] saved {out_path} ({total_w}x{total_h})")

if __name__ == "__main__":
    main()

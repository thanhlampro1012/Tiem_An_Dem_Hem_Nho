#!/usr/bin/env python3
"""
Sinh bộ 55 tệp .webp tách nền mẫu (RGBA có đổ bóng mềm & highlight ấm) trong public/assets/
khớp 1-1 với src/data/AssetManifest.ts và ASSET_PIPELINE_55_WEBP_PROMPTS.md.
"""
from __future__ import annotations

import math
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_TS = PROJECT_ROOT / "src" / "data" / "AssetManifest.ts"
PUBLIC_DIR = PROJECT_ROOT / "public"


def hex_to_rgba(hex_str: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def parse_manifest_entries() -> list[dict[str, object]]:
    content = MANIFEST_TS.read_text(encoding="utf-8")
    pattern = re.compile(
        r"key:\s*'([^']+)'\s*,\s*relativePath:\s*'([^']+)'\s*,\s*category:\s*'([^']+)'\s*,\s*width:\s*(\d+)\s*,\s*height:\s*(\d+)\s*,\s*tintHex:\s*'([^']+)'"
    )
    entries: list[dict[str, object]] = []
    for m in pattern.finditer(content):
        entries.append(
            {
                "key": m.group(1),
                "relativePath": m.group(2),
                "category": m.group(3),
                "width": int(m.group(4)),
                "height": int(m.group(5)),
                "tintHex": m.group(6),
            }
        )
    return entries


def render_asset_webp(entry: dict[str, object]) -> Path:
    key = str(entry["key"])
    rel_path = str(entry["relativePath"])
    cat = str(entry["category"])
    w = int(entry["width"])
    h = int(entry["height"])
    tint = str(entry["tintHex"])

    out_path = PUBLIC_DIR / rel_path
    out_path.parent.mkdir(parents=True, exist_ok=True)

    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    r, g, b, _ = hex_to_rgba(tint, 255)

    if key == "bg_rainy_alley":
        draw = ImageDraw.Draw(img)
        for y in range(h):
            t = y / max(1, h - 1)
            cr = int(12 + t * 24)
            cg = int(18 + t * 28)
            cb = int(40 + t * 44)
            draw.line([(0, y), (w, y)], fill=(cr, cg, cb, 255))
        bokeh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        bd = ImageDraw.Draw(bokeh)
        spots = [
            (int(w * 0.24), int(h * 0.28), 58, (56, 189, 248, 95)),
            (int(w * 0.34), int(h * 0.36), 44, (244, 114, 182, 95)),
            (int(w * 0.72), int(h * 0.30), 56, (251, 191, 36, 95)),
            (int(w * 0.63), int(h * 0.38), 40, (129, 140, 248, 95)),
        ]
        for sx, sy, sr, col in spots:
            bd.ellipse((sx - sr, sy - sr, sx + sr, sy + sr), fill=col)
        bokeh = bokeh.filter(ImageFilter.GaussianBlur(18))
        img = Image.alpha_composite(img, bokeh)
    elif key == "mid_wooden_stall":
        draw = ImageDraw.Draw(img)
        pillar_w = int(w * 0.07)
        roof_h = int(h * 0.09)
        draw.rectangle((0, 0, pillar_w, int(h * 0.66)), fill=(52, 31, 18, 255))
        draw.rectangle((w - pillar_w, 0, w, int(h * 0.66)), fill=(52, 31, 18, 255))
        draw.rectangle((0, 0, w, roof_h), fill=(42, 24, 14, 255))
    elif key == "fg_wood_counter":
        draw = ImageDraw.Draw(img)
        for y in range(h):
            t = y / max(1, h - 1)
            cr = int(124 - t * 58)
            cg = int(74 - t * 38)
            cb = int(39 - t * 22)
            draw.line([(0, y), (w, y)], fill=(cr, cg, cb, 255))
        draw.rectangle((0, 0, w, 4), fill=(253, 224, 71, 95))
    elif cat == "customers":
        shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        sd.ellipse((int(w * 0.16), int(h * 0.45), int(w * 0.84), int(h * 0.98)), fill=(0, 0, 0, 110))
        shadow = shadow.filter(ImageFilter.GaussianBlur(10))
        img = Image.alpha_composite(img, shadow)

        draw = ImageDraw.Draw(img)
        # Vai & áo khoác ấm
        draw.pieslice(
            (int(w * 0.14), int(h * 0.46), int(w * 0.86), int(h * 1.18)),
            180,
            360,
            fill=(r, g, b, 248),
        )
        # Gương mặt bán tả thực ấm đèn 2700K
        fx0, fy0, fx1, fy1 = int(w * 0.31), int(h * 0.16), int(w * 0.69), int(h * 0.52)
        draw.ellipse((fx0, fy0, fx1, fy1), fill=(248, 216, 188, 255))
        draw.chord((fx0 - 4, fy0 - 8, fx1 + 4, int(h * 0.36)), 175, 5, fill=(38, 32, 30, 255))
        # Đôi mắt có đốm sáng đèn lồng
        ey = int(h * 0.34)
        for ex in (int(w * 0.42), int(w * 0.58)):
            draw.ellipse((ex - 6, ey - 6, ex + 6, ey + 6), fill=(35, 25, 20, 255))
            draw.ellipse((ex - 3, ey - 4, ex, ey - 1), fill=(254, 243, 199, 240))
    else:
        # Nguyên liệu phân lớp & Đồ trang trí tách nền có bóng đổ mềm + specular highlight
        shadow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow)
        pad_x, pad_y = int(w * 0.16), int(h * 0.18)
        sd.ellipse((pad_x, pad_y + 6, w - pad_x, h - pad_y + 8), fill=(15, 8, 4, 125))
        shadow = shadow.filter(ImageFilter.GaussianBlur(8))
        img = Image.alpha_composite(img, shadow)

        body = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        bd = ImageDraw.Draw(body)
        bd.ellipse(
            (pad_x, pad_y, w - pad_x, h - pad_y),
            fill=(r, g, b, 238),
            outline=(min(255, r + 42), min(255, g + 38), min(255, b + 30), 255),
            width=3,
        )
        # Highlight bóng mỡ / ánh đèn ấm 2700K
        hx0 = pad_x + int((w - 2 * pad_x) * 0.18)
        hy0 = pad_y + int((h - 2 * pad_y) * 0.14)
        hx1 = pad_x + int((w - 2 * pad_x) * 0.55)
        hy1 = pad_y + int((h - 2 * pad_y) * 0.36)
        bd.ellipse((hx0, hy0, hx1, hy1), fill=(255, 251, 235, 115))
        img = Image.alpha_composite(img, body)

    img.save(out_path, format="WEBP", quality=86, method=4)
    return out_path


def main() -> None:
    entries = parse_manifest_entries()
    if len(entries) != 55:
        raise RuntimeError(f"Expected 55 AssetManifest entries, found {len(entries)}")
    total_bytes = 0
    for entry in entries:
        p = render_asset_webp(entry)
        total_bytes += p.stat().st_size
    mb = total_bytes / (1024 * 1024)
    print(f"[OK] Generated {len(entries)} RGBA .webp assets in public/assets/ (Total: {mb:.2f} MB)")


if __name__ == "__main__":
    main()

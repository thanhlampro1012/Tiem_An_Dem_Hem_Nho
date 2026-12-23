#!/usr/bin/env python3
"""
Sinh bộ 55 tệp .webp bán tả thực phân lớp cao cấp (v3.0 Painterly Semi-Realistic):
- Khử răng cưa 2x supersampling + phủ ánh đèn ấm 2700K có hướng + viền mực ấm + hạt tranh màu nước hữu cơ
- 8 chân dung khách quen phân lớp tóc mái/cổ áo/phụ kiện riêng, 9 Decor ánh kim & 35 nguyên liệu bóng sốt
- Kênh RGBA tách nền chuẩn cho 53 sprite + 2 lớp nền toàn khung, tổng dung lượng < 1.5 MB
- Khớp 1-1 tuyệt đối với src/data/AssetManifest.ts và ASSET_PIPELINE_55_WEBP_PROMPTS.md.
"""
from __future__ import annotations

import math
import random
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

PROJECT_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_TS = PROJECT_ROOT / "src" / "data" / "AssetManifest.ts"
PUBLIC_DIR = PROJECT_ROOT / "public"


def hex_to_rgba(hex_str: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_str.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def lerp_rgb(
    c1: tuple[int, int, int], c2: tuple[int, int, int], t: float
) -> tuple[int, int, int]:
    u = max(0.0, min(1.0, t))
    return (
        int(c1[0] + (c2[0] - c1[0]) * u),
        int(c1[1] + (c2[1] - c1[1]) * u),
        int(c1[2] + (c2[2] - c1[2]) * u),
    )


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


def add_soft_shadow(
    base: Image.Image, bbox: tuple[int, int, int, int], alpha: int = 128, blur: int = 14
) -> Image.Image:
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse(bbox, fill=(12, 6, 3, alpha))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(base, sh)


def add_glow(
    base: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    color: tuple[int, int, int, int],
    blur: int = 20,
) -> Image.Image:
    gl = Image.new("RGBA", base.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(gl)
    gd.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=color)
    gl = gl.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(base, gl)


def draw_radial_disc(
    img: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    inner_rgb: tuple[int, int, int],
    outer_rgb: tuple[int, int, int],
    alpha: int = 255,
    steps: int = 22,
    offset_x: float = -0.18,
    offset_y: float = -0.18,
) -> None:
    d = ImageDraw.Draw(img)
    for i in range(steps, 0, -1):
        t = i / steps
        col = lerp_rgb(inner_rgb, outer_rgb, t ** 0.85)
        irx = max(1, int(rx * t))
        iry = max(1, int(ry * t))
        ox = int(cx + (1.0 - t) * rx * offset_x)
        oy = int(cy + (1.0 - t) * ry * offset_y)
        d.ellipse((ox - irx, oy - iry, ox + irx, oy + iry), fill=(*col, alpha))


def apply_warm_rim_polish(img: Image.Image, seed_key: str, subtle_grain: bool = True) -> Image.Image:
    """Phủ ánh hắt đèn vàng 2700K nhẹ từ phía trên-trái, viền mực ấm dịu và hạt tranh màu nước chỉ trong vùng có alpha."""
    if not subtle_grain:
        return img
    w, h = img.size
    rng = random.Random(hash(seed_key) & 0xFFFFFFFF)

    # 1. Ánh đèn ấm 2700K mềm ở góc trên-trái (chỉ bám trên pixel có alpha > 0, giữ nguyên nền trong suốt 100%)
    alpha_ch = img.getchannel("A")
    warm_wash = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    wd = ImageDraw.Draw(warm_wash)
    wd.ellipse((-int(w * 0.12), -int(h * 0.14), int(w * 0.72), int(h * 0.62)), fill=(255, 228, 168, 34))
    warm_wash = warm_wash.filter(ImageFilter.GaussianBlur(max(6, min(w, h) // 14)))
    wa = warm_wash.getchannel("A")
    masked_wa = Image.eval(alpha_ch, lambda a: 255 if a > 90 else 0)
    final_wa = Image.composite(wa, Image.new("L", (w, h), 0), masked_wa)
    warm_wash.putalpha(final_wa)
    img = Image.alpha_composite(img, warm_wash)

    # 2. Hạt tranh màu nước hữu cơ tinh tế
    grain = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grain)
    speck_count = min(280, max(55, (w * h) // 620))
    for _ in range(speck_count):
        gx = rng.randint(4, max(5, w - 5))
        gy = rng.randint(4, max(5, h - 5))
        _, _, _, a = img.getpixel((gx, gy))
        if a > 120:
            bright = rng.random() > 0.44
            col = (255, 246, 215, rng.randint(14, 34)) if bright else (28, 14, 6, rng.randint(14, 30))
            rad = rng.randint(1, 3)
            gd.ellipse((gx - rad, gy - rad, gx + rad, gy + rad), fill=col)
    return Image.alpha_composite(img, grain)


def render_environment(key: str, w: int, h: int, tint: str) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if key == "bg_rainy_alley":
        for y in range(h):
            t = y / max(1, h - 1)
            col = lerp_rgb((9, 15, 38), (32, 42, 74), t) if t < 0.66 else lerp_rgb((20, 28, 48), (8, 12, 24), (t - 0.66) / 0.34)
            d.line([(0, y), (w, y)], fill=(*col, 255))
        # Dãy nhà sâu nhiều tầng & mái ngói ẩm nước hai bên hẻm
        d.rectangle((0, int(h * 0.08), int(w * 0.21), int(h * 0.72)), fill=(10, 15, 30, 240))
        d.polygon([(0, int(h * 0.14)), (int(w * 0.24), int(h * 0.19)), (int(w * 0.21), int(h * 0.24)), (0, int(h * 0.20))], fill=(18, 26, 48, 245))
        d.rectangle((int(w * 0.21), int(h * 0.24), int(w * 0.33), int(h * 0.68)), fill=(16, 23, 44, 225))
        d.rectangle((int(w * 0.67), int(h * 0.22), int(w * 0.79), int(h * 0.68)), fill=(16, 23, 44, 225))
        d.rectangle((int(w * 0.79), int(h * 0.08), w, int(h * 0.72)), fill=(10, 15, 30, 240))
        d.polygon([(w, int(h * 0.14)), (int(w * 0.76), int(h * 0.19)), (int(w * 0.79), int(h * 0.24)), (w, int(h * 0.20))], fill=(18, 26, 48, 245))
        # Dây điện giăng ngang hẻm xa
        d.arc((int(w * 0.16), int(h * 0.08), int(w * 0.84), int(h * 0.30)), 10, 170, fill=(30, 41, 59, 150), width=2)
        d.arc((int(w * 0.20), int(h * 0.15), int(w * 0.80), int(h * 0.36)), 10, 170, fill=(30, 41, 59, 120), width=2)
        # Cửa sổ & bảng hiệu nhỏ phát sáng ấm
        for wx, wy, col in [
            (0.07, 0.28, (251, 191, 36, 150)),
            (0.14, 0.39, (253, 224, 71, 125)),
            (0.84, 0.26, (251, 146, 60, 145)),
            (0.90, 0.41, (56, 189, 248, 120)),
            (0.71, 0.36, (244, 114, 182, 130)),
        ]:
            d.rounded_rectangle((int(w * wx), int(h * wy), int(w * wx) + 24, int(h * wy) + 34), radius=4, fill=col)
        # Lát đá hẻm ướt có phối cảnh
        road_y = int(h * 0.66)
        for row in range(8):
            ry = road_y + int(((row / 8) ** 1.25) * (h - road_y))
            d.line([(0, ry), (w, ry)], fill=(148, 163, 184, 28), width=2)
        for col_i in range(-4, 5):
            d.line([(w // 2 + col_i * 55, road_y), (w // 2 + col_i * 180, h)], fill=(148, 163, 184, 22), width=2)
        bokeh_specs = [
            (0.24, 0.33, 66, (56, 189, 248, 108)),
            (0.35, 0.41, 50, (244, 114, 182, 108)),
            (0.72, 0.33, 64, (251, 191, 36, 110)),
            (0.62, 0.43, 46, (129, 140, 248, 112)),
        ]
        for bx, by, br, col in bokeh_specs:
            img = add_glow(img, int(w * bx), int(h * by), br, br, col, blur=26)
            img = add_glow(img, int(w * bx), int(h * 0.83), int(br * 0.55), int(h * 0.15), (*col[:3], 68), blur=20)
        return img

    if key == "mid_wooden_stall":
        pillar_w = int(w * 0.075)
        roof_h = int(h * 0.105)
        for x in range(pillar_w):
            t = x / max(1, pillar_w)
            c = lerp_rgb((34, 19, 10), (88, 52, 28), math.sin(t * math.pi * 0.85))
            d.line([(x, 0), (x, int(h * 0.68))], fill=(*c, 255))
            d.line([(w - 1 - x, 0), (w - 1 - x, int(h * 0.68))], fill=(*c, 255))
        for y in range(roof_h):
            t = y / max(1, roof_h)
            c = lerp_rgb((30, 16, 8), (82, 48, 25), t)
            d.line([(0, y), (w, y)], fill=(*c, 255))
        # Thanh nẹp gỗ & đinh đồng cổ dưới mái hiên
        d.rectangle((0, roof_h - 6, w, roof_h), fill=(217, 119, 6, 200))
        for dx in range(int(w * 0.04), w, int(w * 0.08)):
            d.ellipse((dx - 4, roof_h - 14, dx + 4, roof_h - 6), fill=(253, 224, 71, 190))
        return img

    if key == "fg_wood_counter":
        for y in range(h):
            t = y / max(1, h - 1)
            col = lerp_rgb((142, 84, 44), (44, 23, 11), t ** 0.9)
            d.line([(0, y), (w, y)], fill=(*col, 255))
        # Vân gỗ tuyết tùng mềm mại & mắt gỗ tự nhiên
        for row in range(1, 18):
            gy = int((h / 18) * row)
            pts = [(x, gy + int(math.sin(x * 0.014 + row * 0.8) * 4 + math.cos(x * 0.005 + row) * 2)) for x in range(0, w + 24, 24)]
            d.line(pts, fill=(38, 19, 9, 78 if row % 2 == 0 else 44), width=2)
        d.rectangle((0, 0, w, 7), fill=(254, 240, 138, 135))
        d.rectangle((0, 7, w, 12), fill=(180, 83, 9, 105))
        img = add_glow(img, w // 2, int(h * 0.34), int(w * 0.34), int(h * 0.46), (251, 146, 60, 56), blur=38)
        return img

    if key == "decor_lantern_silk":
        img = add_glow(img, w // 2, int(h * 0.52), int(w * 0.36), int(h * 0.38), (251, 191, 36, 115), blur=22)
        d = ImageDraw.Draw(img)
        d.line([(w // 2, int(h * 0.07)), (w // 2, int(h * 0.23))], fill=(253, 230, 138, 255), width=6)
        draw_radial_disc(img, w // 2, int(h * 0.52), int(w * 0.29), int(h * 0.29), (254, 249, 195), (168, 22, 22), 252, offset_x=0.0, offset_y=-0.06)
        d = ImageDraw.Draw(img)
        for dx in (-0.17, -0.06, 0.06, 0.17):
            d.arc((int(w * (0.21 + dx)), int(h * 0.23), int(w * (0.79 + dx)), int(h * 0.81)), 0, 360, fill=(120, 22, 22, 135), width=3)
        d.rounded_rectangle((int(w * 0.35), int(h * 0.20), int(w * 0.65), int(h * 0.26)), radius=6, fill=(41, 24, 14, 255), outline=(245, 158, 11, 220), width=3)
        d.rounded_rectangle((int(w * 0.35), int(h * 0.78), int(w * 0.65), int(h * 0.84)), radius=6, fill=(41, 24, 14, 255), outline=(245, 158, 11, 220), width=3)
        for tx in (-10, -4, 0, 4, 10):
            d.line([(w // 2 + tx, int(h * 0.84)), (w // 2 + tx, int(h * 0.95))], fill=(245, 158, 11, 248), width=3)
        return apply_warm_rim_polish(img, key)

    if key == "decor_noren_curtain":
        flap_w = int((w - 60) / 4)
        for i in range(4):
            x0 = 20 + i * (flap_w + 8)
            x1 = x0 + flap_w - 4
            y0, y1 = int(h * 0.12), int(h * 0.89)
            d.rounded_rectangle((x0, y0, x1, y1), radius=8, fill=(24, 48, 120, 245), outline=(147, 197, 253, 135), width=3)
            # Nếp vải đổ bóng dọc tinh tế
            d.rectangle((x0 + 6, y0 + 4, x0 + 18, y1 - 4), fill=(15, 29, 78, 85))
            d.rectangle((x1 - 16, y0 + 4, x1 - 5, y1 - 4), fill=(96, 165, 250, 40))
            cx = (x0 + x1) // 2
            cy = int(h * 0.62)
            for rad in (14, 24, 34):
                d.arc((cx - rad, cy - rad, cx + rad, cy + rad), 185, 355, fill=(254, 243, 199, 190), width=3)
        d.line([(14, int(h * 0.12)), (w - 14, int(h * 0.12))], fill=(120, 53, 15, 255), width=11)
        return apply_warm_rim_polish(img, key)

    if key == "decor_calico_cat":
        img = add_soft_shadow(img, (int(w * 0.14), int(h * 0.62), int(w * 0.86), int(h * 0.90)), 125, 12)
        draw_radial_disc(img, w // 2, int(h * 0.74), int(w * 0.37), int(h * 0.14), (195, 42, 42), (115, 18, 18), 250)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.13), int(h * 0.60), int(w * 0.87), int(h * 0.88)), outline=(251, 191, 36, 185), width=4)
        draw_radial_disc(img, int(w * 0.52), int(h * 0.56), int(w * 0.30), int(h * 0.22), (255, 252, 240), (235, 222, 198), 255)
        draw_radial_disc(img, int(w * 0.42), int(h * 0.50), int(w * 0.14), int(h * 0.12), (249, 115, 22), (194, 65, 12), 248)
        draw_radial_disc(img, int(w * 0.66), int(h * 0.50), int(w * 0.11), int(h * 0.11), (68, 64, 60), (28, 25, 23), 245)
        draw_radial_disc(img, int(w * 0.34), int(h * 0.44), int(w * 0.15), int(h * 0.14), (255, 252, 242), (238, 224, 200), 255)
        d = ImageDraw.Draw(img)
        d.polygon([(int(w * 0.22), int(h * 0.36)), (int(w * 0.26), int(h * 0.18)), (int(w * 0.34), int(h * 0.31))], fill=(234, 88, 12, 255))
        d.polygon([(int(w * 0.25), int(h * 0.33)), (int(w * 0.27), int(h * 0.23)), (int(w * 0.31), int(h * 0.31))], fill=(251, 182, 206, 220))
        d.polygon([(int(w * 0.36), int(h * 0.31)), (int(w * 0.43), int(h * 0.18)), (int(w * 0.47), int(h * 0.36))], fill=(41, 37, 36, 255))
        d.arc((int(w * 0.26), int(h * 0.42), int(w * 0.33), int(h * 0.47)), 10, 170, fill=(41, 37, 36, 255), width=4)
        d.arc((int(w * 0.36), int(h * 0.42), int(w * 0.43), int(h * 0.47)), 10, 170, fill=(41, 37, 36, 255), width=4)
        # Mũi hồng & râu mèo
        d.polygon([(int(w * 0.33), int(h * 0.48)), (int(w * 0.36), int(h * 0.48)), (int(w * 0.345), int(h * 0.505))], fill=(244, 114, 182, 255))
        for wy in (-3, 4):
            d.line([(int(w * 0.22), int(h * 0.49) + wy), (int(w * 0.14), int(h * 0.48) + wy * 2)], fill=(120, 113, 108, 195), width=2)
            d.line([(int(w * 0.46), int(h * 0.49) + wy), (int(w * 0.54), int(h * 0.48) + wy * 2)], fill=(120, 113, 108, 195), width=2)
        return apply_warm_rim_polish(img, key)

    if key == "decor_lofi_radio":
        img = add_soft_shadow(img, (int(w * 0.14), int(h * 0.72), int(w * 0.86), int(h * 0.89)), 120, 11)
        d = ImageDraw.Draw(img)
        d.line([(int(w * 0.76), int(h * 0.32)), (int(w * 0.89), int(h * 0.09))], fill=(228, 228, 231, 245), width=5)
        d.ellipse((int(w * 0.89) - 5, int(h * 0.09) - 5, int(w * 0.89) + 5, int(h * 0.09) + 5), fill=(253, 224, 71, 255))
        d.rounded_rectangle((int(w * 0.13), int(h * 0.27), int(w * 0.87), int(h * 0.81)), radius=22, fill=(116, 52, 16, 255), outline=(217, 119, 6, 245), width=5)
        img = add_glow(img, int(w * 0.38), int(h * 0.44), int(w * 0.20), int(h * 0.10), (254, 240, 138, 120), blur=12)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((int(w * 0.19), int(h * 0.35), int(w * 0.56), int(h * 0.53)), radius=8, fill=(254, 243, 199, 250), outline=(146, 64, 14, 255), width=3)
        for tx in range(int(w * 0.23), int(w * 0.54), 12):
            d.line([(tx, int(h * 0.41)), (tx, int(h * 0.48))], fill=(120, 53, 15, 160), width=2)
        d.line([(int(w * 0.38), int(h * 0.36)), (int(w * 0.38), int(h * 0.52))], fill=(220, 38, 38, 255), width=4)
        for sy in range(int(h * 0.37), int(h * 0.73), 9):
            d.line([(int(w * 0.62), sy), (int(w * 0.81), sy)], fill=(69, 26, 3, 230), width=4)
        for kx in (0.28, 0.46):
            draw_radial_disc(img, int(w * kx), int(h * 0.64), 16, 16, (253, 224, 71), (146, 64, 14), 255)
        return apply_warm_rim_polish(img, key)

    if key == "decor_bonsai_pine":
        img = add_soft_shadow(img, (int(w * 0.22), int(h * 0.78), int(w * 0.78), int(h * 0.92)), 118, 10)
        d = ImageDraw.Draw(img)
        d.polygon([(int(w * 0.23), int(h * 0.67)), (int(w * 0.77), int(h * 0.67)), (int(w * 0.68), int(h * 0.87)), (int(w * 0.32), int(h * 0.87))], fill=(29, 78, 216, 255), outline=(147, 197, 253, 195), width=4)
        d.rectangle((int(w * 0.21), int(h * 0.64), int(w * 0.79), int(h * 0.70)), fill=(30, 64, 175, 255))
        d.line([(int(w * 0.50), int(h * 0.67)), (int(w * 0.39), int(h * 0.50)), (int(w * 0.56), int(h * 0.33))], fill=(104, 62, 34, 255), width=20)
        d.line([(int(w * 0.46), int(h * 0.58)), (int(w * 0.62), int(h * 0.45))], fill=(120, 72, 40, 255), width=12)
        for cx, cy, rx, ry in [(0.33, 0.46, 0.19, 0.11), (0.65, 0.41, 0.20, 0.12), (0.50, 0.26, 0.23, 0.13), (0.45, 0.35, 0.16, 0.09)]:
            draw_radial_disc(img, int(w * cx), int(h * cy), int(w * rx), int(h * ry), (134, 239, 172), (18, 76, 42), 252)
        return apply_warm_rim_polish(img, key)

    if key == "decor_spice_shelf":
        img = add_soft_shadow(img, (int(w * 0.10), int(h * 0.76), int(w * 0.90), int(h * 0.89)), 112, 10)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((int(w * 0.09), int(h * 0.70), int(w * 0.91), int(h * 0.80)), radius=8, fill=(104, 62, 34, 255), outline=(180, 110, 52, 200), width=3)
        jars = [(0.21, (220, 38, 38), (254, 202, 202)), (0.39, (234, 179, 8), (254, 249, 195)), (0.57, (22, 163, 74), (187, 247, 208))]
        for jx, col, hi in jars:
            x0, x1 = int(w * jx) - 22, int(w * jx) + 22
            d.rounded_rectangle((x0, int(h * 0.32), x1, int(h * 0.70)), radius=12, fill=(*col, 242), outline=(254, 243, 199, 190), width=3)
            d.rounded_rectangle((x0 + 5, int(h * 0.38), x0 + 13, int(h * 0.62)), radius=4, fill=(*hi, 120))
            d.rounded_rectangle((x0 + 4, int(h * 0.23), x1 - 4, int(h * 0.33)), radius=5, fill=(120, 53, 15, 255))
        draw_radial_disc(img, int(w * 0.78), int(h * 0.50), 30, 30, (254, 249, 195), (168, 78, 12), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.78) - 22, int(h * 0.50) - 22, int(w * 0.78) + 22, int(h * 0.50) + 22), fill=(255, 251, 235, 245))
        d.line([(int(w * 0.78), int(h * 0.50)), (int(w * 0.82), int(h * 0.40))], fill=(220, 38, 38, 255), width=4)
        return apply_warm_rim_polish(img, key)

    if key == "decor_brass_fan":
        img = add_soft_shadow(img, (int(w * 0.24), int(h * 0.80), int(w * 0.76), int(h * 0.93)), 118, 10)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((int(w * 0.29), int(h * 0.76), int(w * 0.71), int(h * 0.88)), radius=12, fill=(120, 53, 15, 255), outline=(245, 158, 11, 230), width=4)
        d.rectangle((int(w * 0.45), int(h * 0.56), int(w * 0.55), int(h * 0.78)), fill=(180, 83, 9, 255))
        cx, cy, rad = w // 2, int(h * 0.44), int(w * 0.31)
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(251, 191, 36, 52), outline=(217, 119, 6, 255), width=6)
        for deg in (20, 140, 260):
            a = math.radians(deg)
            px = cx + int(math.cos(a) * rad * 0.46)
            py = cy + int(math.sin(a) * rad * 0.46)
            draw_radial_disc(img, px, py, 26, 18, (254, 240, 138), (180, 83, 9), 232)
        draw_radial_disc(img, cx, cy, 16, 16, (253, 224, 71), (104, 48, 12), 255)
        return apply_warm_rim_polish(img, key)

    if key == "decor_lucky_cat":
        img = add_soft_shadow(img, (int(w * 0.22), int(h * 0.78), int(w * 0.78), int(h * 0.92)), 118, 10)
        draw_radial_disc(img, w // 2, int(h * 0.62), int(w * 0.27), int(h * 0.26), (255, 253, 244), (222, 206, 180), 255)
        draw_radial_disc(img, w // 2, int(h * 0.36), int(w * 0.21), int(h * 0.19), (255, 253, 244), (228, 214, 188), 255)
        d = ImageDraw.Draw(img)
        d.polygon([(int(w * 0.31), int(h * 0.26)), (int(w * 0.35), int(h * 0.10)), (int(w * 0.45), int(h * 0.22))], fill=(255, 251, 235, 255), outline=(220, 38, 38, 245), width=4)
        d.polygon([(int(w * 0.69), int(h * 0.26)), (int(w * 0.65), int(h * 0.10)), (int(w * 0.55), int(h * 0.22))], fill=(255, 251, 235, 255), outline=(220, 38, 38, 245), width=4)
        d.ellipse((int(w * 0.17), int(h * 0.25), int(w * 0.34), int(h * 0.51)), fill=(255, 251, 235, 255), outline=(217, 119, 6, 225), width=4)
        d.rounded_rectangle((int(w * 0.31), int(h * 0.49), int(w * 0.69), int(h * 0.55)), radius=6, fill=(220, 38, 38, 255))
        draw_radial_disc(img, w // 2, int(h * 0.66), int(w * 0.09), int(h * 0.11), (254, 249, 195), (202, 138, 4), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.41), int(h * 0.55), int(w * 0.59), int(h * 0.77)), outline=(180, 83, 9, 255), width=4)
        d.arc((int(w * 0.38), int(h * 0.33), int(w * 0.46), int(h * 0.39)), 190, 350, fill=(41, 37, 36, 255), width=4)
        d.arc((int(w * 0.54), int(h * 0.33), int(w * 0.62), int(h * 0.39)), 190, 350, fill=(41, 37, 36, 255), width=4)
        return apply_warm_rim_polish(img, key)

    img = add_soft_shadow(img, (int(w * 0.08), int(h * 0.24), int(w * 0.92), int(h * 0.89)), 130, 14)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((int(w * 0.08), int(h * 0.18), int(w * 0.92), int(h * 0.82)), radius=26, fill=(124, 72, 36, 252), outline=(234, 152, 48, 235), width=6)
    d.rounded_rectangle((int(w * 0.13), int(h * 0.26), int(w * 0.87), int(h * 0.74)), radius=16, fill=(92, 52, 24, 248))
    for gy in range(int(h * 0.32), int(h * 0.72), 18):
        d.line([(int(w * 0.15), gy), (int(w * 0.85), gy)], fill=(64, 34, 14, 95), width=2)
    return apply_warm_rim_polish(img, key)


def render_customer(key: str, w: int, h: int, tint: str) -> Image.Image:
    profiles = {
        "cust_guard_minh": ((30, 58, 95), (147, 197, 253), (71, 85, 105), "cap"),
        "cust_student_linh": ((180, 138, 100), (253, 230, 138), (41, 37, 36), "beret"),
        "cust_driver_tuan": ((4, 120, 87), (110, 231, 183), (28, 25, 23), "collar"),
        "cust_musician_khoa": ((49, 46, 129), (199, 210, 254), (30, 27, 75), "scarf"),
        "cust_grandma_sau": ((124, 45, 18), (254, 215, 170), (203, 213, 225), "bun"),
        "cust_office_ha": ((154, 52, 18), (253, 186, 116), (39, 39, 42), "glasses"),
        "cust_chef_kenji": ((55, 65, 81), (229, 231, 235), (107, 114, 128), "mustache"),
        "cust_streamer_miu": ((190, 24, 93), (251, 207, 232), (76, 29, 149), "headphones"),
    }
    coat_rgb, accent_rgb, hair_rgb, accessory = profiles.get(
        key, (hex_to_rgba(tint)[:3], (253, 230, 138), (41, 37, 36), "collar")
    )

    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    img = add_soft_shadow(img, (int(w * 0.14), int(h * 0.44), int(w * 0.86), int(h * 0.96)), 125, 15)
    d = ImageDraw.Draw(img)

    # Thân áo khoác phân khối 3D + ve áo + chi tiết cúc/khóa/dây đeo đặc trưng từng khách
    coat_dark = lerp_rgb(coat_rgb, (14, 10, 8), 0.35)
    coat_light = lerp_rgb(coat_rgb, (255, 244, 218), 0.16)
    d.pieslice((int(w * 0.10), int(h * 0.46), int(w * 0.90), int(h * 1.20)), 180, 360, fill=(*coat_dark, 252))
    d.pieslice((int(w * 0.13), int(h * 0.47), int(w * 0.87), int(h * 1.18)), 180, 360, fill=(*coat_rgb, 255))
    d.arc((int(w * 0.12), int(h * 0.47), int(w * 0.88), int(h * 1.18)), 195, 345, fill=(253, 224, 71, 105), width=6)
    # Nếp vai mềm và đường sống áo giữa
    d.arc((int(w * 0.18), int(h * 0.50), int(w * 0.46), int(h * 0.84)), 190, 265, fill=(*coat_light, 110), width=5)
    d.line([(w // 2, int(h * 0.58)), (w // 2, int(h * 0.96))], fill=(*coat_dark, 180), width=5)

    # Phụ kiện áo đặc trưng từng nhân vật
    if key == "cust_driver_tuan":
        d.line([(int(w * 0.24), int(h * 0.64)), (int(w * 0.76), int(h * 0.64))], fill=(167, 243, 208, 220), width=10)
        d.line([(int(w * 0.22), int(h * 0.72)), (int(w * 0.78), int(h * 0.72))], fill=(240, 253, 244, 180), width=4)
    elif key == "cust_musician_khoa":
        d.line([(int(w * 0.32), int(h * 0.49)), (int(w * 0.70), int(h * 0.94))], fill=(146, 64, 14, 245), width=16)
        d.line([(int(w * 0.32), int(h * 0.49)), (int(w * 0.70), int(h * 0.94))], fill=(251, 191, 36, 140), width=4)
    elif key == "cust_chef_kenji":
        for bx in (0.43, 0.57):
            for by in (0.65, 0.75, 0.85):
                d.ellipse((int(w * bx) - 6, int(h * by) - 6, int(w * bx) + 6, int(h * by) + 6), fill=(229, 231, 235, 240), outline=(31, 41, 55, 220), width=2)
    elif key == "cust_guard_minh":
        d.rounded_rectangle((int(w * 0.59), int(h * 0.62), int(w * 0.71), int(h * 0.68)), radius=5, fill=(250, 204, 21, 245), outline=(146, 64, 14, 220), width=2)
    else:
        for by in (0.68, 0.80):
            d.ellipse((w // 2 - 5, int(h * by) - 5, w // 2 + 5, int(h * by) + 5), fill=(253, 230, 138, 210))

    # Ve áo chữ V / khăn cổ ấm
    d.ellipse((int(w * 0.33), int(h * 0.46), int(w * 0.67), int(h * 0.60)), fill=(*accent_rgb, 248))
    d.polygon([(int(w * 0.43), int(h * 0.48)), (int(w * 0.57), int(h * 0.48)), (int(w * 0.50), int(h * 0.64))], fill=(255, 251, 235, 232))
    # Cổ có bóng cằm đổ nhẹ & gương mặt bán tả thực 3D ấm áp
    d.rectangle((int(w * 0.43), int(h * 0.40), int(w * 0.57), int(h * 0.52)), fill=(228, 178, 142, 255))
    d.ellipse((int(w * 0.42), int(h * 0.43), int(w * 0.58), int(h * 0.49)), fill=(184, 128, 96, 135))
    # Đôi tai nhỏ hai bên + khuyên tai ngọc cho Bà Sáu
    d.ellipse((int(w * 0.28), int(h * 0.31), int(w * 0.35), int(h * 0.40)), fill=(235, 188, 154, 255))
    d.ellipse((int(w * 0.65), int(h * 0.31), int(w * 0.72), int(h * 0.40)), fill=(235, 188, 154, 255))
    if key == "cust_grandma_sau":
        d.ellipse((int(w * 0.29), int(h * 0.38), int(w * 0.33), int(h * 0.42)), fill=(255, 251, 235, 250))
        d.ellipse((int(w * 0.67), int(h * 0.38), int(w * 0.71), int(h * 0.42)), fill=(255, 251, 235, 250))
    draw_radial_disc(img, w // 2, int(h * 0.32), int(w * 0.19), int(h * 0.18), (255, 239, 220), (220, 166, 130), 255)
    # Phấn má ấm nhẹ
    img = add_glow(img, int(w * 0.39), int(h * 0.38), 16, 9, (244, 114, 182, 78), blur=7)
    img = add_glow(img, int(w * 0.61), int(h * 0.38), 16, 9, (244, 114, 182, 78), blur=7)
    d = ImageDraw.Draw(img)

    # Tóc mái & tóc mai buông mềm ôm gương mặt riêng theo giới tính/nhân vật
    if key in ("cust_student_linh", "cust_office_ha", "cust_streamer_miu"):
        d.rounded_rectangle((int(w * 0.27), int(h * 0.24), int(w * 0.35), int(h * 0.50)), radius=14, fill=(*hair_rgb, 248))
        d.rounded_rectangle((int(w * 0.65), int(h * 0.24), int(w * 0.73), int(h * 0.50)), radius=14, fill=(*hair_rgb, 248))
    if accessory == "bun":
        draw_radial_disc(img, w // 2, int(h * 0.12), int(w * 0.11), int(h * 0.07), (241, 245, 249), hair_rgb, 255)
        d = ImageDraw.Draw(img)
    d.chord((int(w * 0.27), int(h * 0.11), int(w * 0.73), int(h * 0.36)), 170, 10, fill=(*hair_rgb, 255))
    # Lọn mái mềm tự nhiên + ánh viền vàng
    for bx in (0.37, 0.46, 0.56, 0.64):
        d.polygon([(int(w * (bx - 0.04)), int(h * 0.21)), (int(w * (bx + 0.04)), int(h * 0.21)), (int(w * bx), int(h * 0.28))], fill=(*hair_rgb, 238))
    d.arc((int(w * 0.32), int(h * 0.14), int(w * 0.68), int(h * 0.30)), 200, 330, fill=(254, 240, 138, 95), width=5)

    if accessory == "cap":
        d.chord((int(w * 0.27), int(h * 0.09), int(w * 0.73), int(h * 0.28)), 180, 360, fill=(23, 37, 84, 255))
        d.rounded_rectangle((int(w * 0.25), int(h * 0.19), int(w * 0.75), int(h * 0.24)), radius=4, fill=(30, 58, 138, 255))
        d.ellipse((int(w * 0.47), int(h * 0.13), int(w * 0.53), int(h * 0.18)), fill=(250, 204, 21, 240))
    elif accessory == "beret":
        d.ellipse((int(w * 0.23), int(h * 0.08), int(w * 0.75), int(h * 0.22)), fill=(153, 27, 27, 252))
    elif accessory == "headphones":
        d.arc((int(w * 0.23), int(h * 0.09), int(w * 0.77), int(h * 0.43)), 180, 360, fill=(244, 114, 182, 255), width=11)
        d.rounded_rectangle((int(w * 0.21), int(h * 0.27), int(w * 0.31), int(h * 0.41)), radius=12, fill=(236, 72, 153, 255), outline=(251, 207, 232, 220), width=3)
        d.rounded_rectangle((int(w * 0.69), int(h * 0.27), int(w * 0.79), int(h * 0.41)), radius=12, fill=(236, 72, 153, 255), outline=(251, 207, 232, 220), width=3)
    elif accessory == "scarf":
        d.rounded_rectangle((int(w * 0.29), int(h * 0.47), int(w * 0.71), int(h * 0.57)), radius=14, fill=(199, 210, 254, 248), outline=(129, 140, 248, 220), width=3)

    # Chân mày + đôi mắt có ánh đèn lồng + sóng mũi nhẹ + nụ cười ấm
    ey = int(h * 0.33)
    for ex in (int(w * 0.42), int(w * 0.58)):
        d.arc((ex - 11, ey - 16, ex + 11, ey - 6), 195, 345, fill=(*hair_rgb, 245), width=4)
        d.ellipse((ex - 8, ey - 8, ex + 8, ey + 8), fill=(32, 22, 18, 255))
        d.ellipse((ex - 4, ey - 6, ex + 1, ey - 1), fill=(255, 247, 215, 250))
        d.ellipse((ex + 2, ey + 2, ex + 5, ey + 5), fill=(253, 224, 71, 165))
        if accessory == "glasses":
            d.ellipse((ex - 16, ey - 14, ex + 16, ey + 14), outline=(253, 230, 138, 235), width=4)
    if accessory == "glasses":
        d.line([(int(w * 0.46), ey), (int(w * 0.54), ey)], fill=(253, 230, 138, 235), width=4)
    if accessory == "mustache":
        d.arc((int(w * 0.40), int(h * 0.38), int(w * 0.50), int(h * 0.43)), 180, 360, fill=(*hair_rgb, 255), width=5)
        d.arc((int(w * 0.50), int(h * 0.38), int(w * 0.60), int(h * 0.43)), 180, 360, fill=(*hair_rgb, 255), width=5)
    d.arc((int(w * 0.44), int(h * 0.37), int(w * 0.56), int(h * 0.44)), 18, 162, fill=(124, 45, 18, 255), width=4)
    return apply_warm_rim_polish(img, key)


def render_ingredient(key: str, w: int, h: int, tint: str) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy = w // 2, h // 2
    r, g, b, _ = hex_to_rgba(tint, 255)

    if key == "noodle_bowl_ceramic":
        img = add_soft_shadow(img, (int(w * 0.09), int(h * 0.15), int(w * 0.91), int(h * 0.93)), 145, 16)
        draw_radial_disc(img, cx, cy, int(w * 0.43), int(h * 0.43), (78, 64, 56), (22, 18, 16), 255)
        draw_radial_disc(img, cx, cy, int(w * 0.35), int(h * 0.35), (42, 34, 30), (18, 14, 12), 255, offset_x=0.1, offset_y=0.1)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.08), int(h * 0.08), int(w * 0.92), int(h * 0.92)), outline=(228, 174, 92, 255), width=10)
        d.arc((int(w * 0.11), int(h * 0.11), int(w * 0.89), int(h * 0.89)), 205, 315, fill=(255, 248, 220, 145), width=5)
        return apply_warm_rim_polish(img, key)

    if key.startswith("broth_"):
        inner = (254, 245, 165) if key == "broth_bone_clear" else (248, 113, 113) if key == "broth_spicy_red" else (254, 238, 175)
        outer = (176, 112, 10) if key == "broth_bone_clear" else (140, 22, 22) if key == "broth_spicy_red" else (168, 76, 10)
        draw_radial_disc(img, cx, cy, int(w * 0.42), int(h * 0.42), inner, outer, 226)
        d = ImageDraw.Draw(img)
        for i in range(11):
            ang = i * 0.58
            dist = (0.14 + (i % 3) * 0.09) * w
            ox = cx + int(math.cos(ang) * dist)
            oy = cy + int(math.sin(ang) * dist * 0.92)
            col = (254, 202, 202, 185) if key == "broth_spicy_red" else (255, 252, 235, 160)
            rad = 6 + (i % 4) * 2
            d.ellipse((ox - rad, oy - int(rad * 0.7), ox + rad, oy + int(rad * 0.7)), fill=col)
        d.arc((int(w * 0.18), int(h * 0.18), int(w * 0.82), int(h * 0.82)), 200, 290, fill=(255, 255, 245, 130), width=6)
        return apply_warm_rim_polish(img, key)

    if key.startswith("noodle_base_"):
        strand_col = (250, 252, 255, 248) if key == "noodle_base_pho" else (254, 249, 195, 222) if key == "noodle_base_glass" else (250, 204, 21, 250)
        shade_col = (203, 213, 225, 180) if key == "noodle_base_pho" else (217, 175, 58, 150) if key == "noodle_base_glass" else (180, 110, 12, 190)
        line_w = 11 if key == "noodle_base_pho" else 7
        for i in range(-5, 6):
            off = i * 11
            d.arc((int(w * 0.16) + off, int(h * 0.22), int(w * 0.84) + off, int(h * 0.82)), 22, 168, fill=shade_col, width=line_w + 3)
            d.arc((int(w * 0.16) + off, int(h * 0.19), int(w * 0.84) + off, int(h * 0.79)), 22, 168, fill=strand_col, width=line_w)
            d.arc((int(w * 0.20), int(h * 0.24) + off // 2, int(w * 0.80), int(h * 0.78) + off // 2), 198, 342, fill=strand_col, width=max(4, line_w - 2))
        return apply_warm_rim_polish(img, key)

    if key == "top_chashu_pork":
        for i in range(3):
            ox = int(w * (0.33 + i * 0.15))
            oy = int(h * (0.41 + i * 0.08))
            draw_radial_disc(img, ox, oy, int(w * 0.23), int(h * 0.16), (225, 134, 62), (112, 38, 14), 252)
            d = ImageDraw.Draw(img)
            d.ellipse((ox - int(w * 0.23), oy - int(h * 0.16), ox + int(w * 0.23), oy + int(h * 0.16)), outline=(254, 215, 170, 235), width=5)
            d.arc((ox - int(w * 0.14), oy - int(h * 0.09), ox + int(w * 0.14), oy + int(h * 0.09)), 20, 240, fill=(255, 237, 213, 165), width=4)
        return apply_warm_rim_polish(img, key)

    if key == "top_soft_egg":
        img = add_soft_shadow(img, (int(w * 0.17), int(h * 0.22), int(w * 0.83), int(h * 0.85)), 120, 10)
        draw_radial_disc(img, cx, cy, int(w * 0.35), int(h * 0.31), (255, 253, 245), (235, 222, 198), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.15), int(h * 0.19), int(w * 0.85), int(h * 0.81)), outline=(196, 142, 68, 235), width=5)
        draw_radial_disc(img, cx, cy, int(w * 0.19), int(h * 0.19), (254, 240, 138), (220, 74, 12), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((cx - 12, cy - 12, cx - 2, cy - 2), fill=(255, 255, 255, 235))
        return apply_warm_rim_polish(img, key)

    if key == "top_red_shrimp":
        d.arc((int(w * 0.17), int(h * 0.17), int(w * 0.83), int(h * 0.83)), 28, 252, fill=(244, 63, 94, 252), width=26)
        d.arc((int(w * 0.21), int(h * 0.21), int(w * 0.79), int(h * 0.79)), 42, 238, fill=(255, 228, 230, 220), width=7)
        for seg_deg in (70, 115, 160, 205):
            a = math.radians(seg_deg)
            x0, y0 = cx + int(math.cos(a) * w * 0.22), cy + int(math.sin(a) * h * 0.22)
            x1, y1 = cx + int(math.cos(a) * w * 0.35), cy + int(math.sin(a) * h * 0.35)
            d.line([(x0, y0), (x1, y1)], fill=(255, 241, 242, 195), width=4)
        return apply_warm_rim_polish(img, key)

    if key == "top_scallion_herbs":
        for i in range(15):
            ang = i * 0.46
            dist = (0.10 + (i % 3) * 0.11) * w
            sx = cx + int(math.cos(ang) * dist)
            sy = cy + int(math.sin(ang) * dist * 0.86)
            col = (22, 163, 74, 250) if i % 2 == 0 else (74, 222, 128, 245)
            d.ellipse((sx - 11, sy - 10, sx + 11, sy + 10), fill=col)
            d.ellipse((sx - 5, sy - 4, sx + 5, sy + 4), fill=(220, 252, 231, 240))
        return apply_warm_rim_polish(img, key)

    if key == "grill_grate_charcoal":
        d.rounded_rectangle((int(w * 0.07), int(h * 0.13), int(w * 0.93), int(h * 0.87)), radius=20, fill=(26, 22, 20, 255), outline=(87, 83, 78, 220), width=5)
        draw_radial_disc(img, cx, cy, int(w * 0.38), int(h * 0.30), (254, 215, 102), (120, 24, 20), 248, offset_x=0.0, offset_y=0.0)
        for i in range(-3, 4):
            draw_radial_disc(img, cx + i * 38, cy + (i % 2) * 18, 20, 13, (254, 249, 195), (220, 38, 38), 230, offset_x=0.0, offset_y=0.0)
        d = ImageDraw.Draw(img)
        for gx in range(int(w * 0.13), int(w * 0.89), 24):
            d.line([(gx + 2, int(h * 0.16)), (gx + 2, int(h * 0.84))], fill=(15, 12, 10, 175), width=6)
            d.line([(gx, int(h * 0.16)), (gx, int(h * 0.84))], fill=(148, 142, 136, 245), width=5)
        return apply_warm_rim_polish(img, key)

    if key in ("grill_pork_skewer", "grill_beef_mushroom"):
        d.line([(int(w * 0.06), cy), (int(w * 0.94), cy)], fill=(253, 230, 138, 255), width=8)
        for i in range(-2, 3):
            mx = cx + i * 34
            if key == "grill_beef_mushroom":
                d.rounded_rectangle((mx - 9, cy - 36, mx + 9, cy + 36), radius=7, fill=(254, 246, 212, 250), outline=(214, 180, 120, 210), width=2)
                draw_radial_disc(img, mx, cy, 18, 23, (175, 42, 32), (82, 24, 16), 255)
            else:
                draw_radial_disc(img, mx, cy, 20, 26, (242, 114, 38), (132, 42, 14), 255)
            d = ImageDraw.Draw(img)
            d.line([(mx - 9, cy - 11), (mx + 9, cy + 11)], fill=(69, 26, 3, 150), width=4)
        return apply_warm_rim_polish(img, key)

    if key == "grill_garlic_bread":
        img = add_soft_shadow(img, (int(w * 0.11), int(h * 0.23), int(w * 0.89), int(h * 0.85)), 118, 12)
        draw_radial_disc(img, cx, cy, int(w * 0.39), int(h * 0.29), (254, 243, 165), (186, 118, 12), 255)
        d = ImageDraw.Draw(img)
        for sx in (-46, -16, 14, 44):
            d.line([(cx + sx - 9, cy - 17), (cx + sx + 9, cy + 17)], fill=(132, 58, 12, 185), width=6)
            d.ellipse((cx + sx - 3, cy - 4, cx + sx + 5, cy + 4), fill=(74, 222, 128, 215))
        return apply_warm_rim_polish(img, key)

    if key.startswith("glaze_"):
        img = add_glow(img, cx, cy, int(w * 0.35), int(h * 0.19), (r, g, b, 175), blur=9)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.21), int(h * 0.33), int(w * 0.65), int(h * 0.44)), fill=(255, 252, 238, 185))
        return img

    if key == "top_toasted_sesame":
        for i in range(24):
            col_idx = i % 8
            row_idx = i // 8
            sx = int(w * (0.18 + col_idx * 0.092)) + ((row_idx * 11) % 13 - 6)
            sy = int(h * (0.30 + row_idx * 0.20)) + ((col_idx * 9) % 11 - 5)
            d.ellipse((sx - 9, sy - 5, sx + 9, sy + 5), fill=(254, 243, 199, 252), outline=(180, 115, 28, 235), width=2)
            d.ellipse((sx - 4, sy - 2, sx + 1, sy), fill=(255, 255, 255, 200))
        return img

    if key == "fryer_oil_vat":
        d.rounded_rectangle((int(w * 0.07), int(h * 0.11), int(w * 0.93), int(h * 0.89)), radius=20, fill=(82, 82, 91, 255), outline=(228, 228, 231, 220), width=6)
        draw_radial_disc(img, cx, cy, int(w * 0.38), int(h * 0.32), (254, 224, 92), (172, 78, 8), 252, offset_x=0.0, offset_y=-0.08)
        return apply_warm_rim_polish(img, key)

    if key == "fry_crispy_chicken":
        for i in (-1, 0, 1):
            ox = cx + i * 54
            draw_radial_disc(img, ox, cy, 32, 25, (253, 210, 74), (168, 72, 10), 255)
            d = ImageDraw.Draw(img)
            for k in range(5):
                kx = ox - 16 + k * 8
                ky = cy + ((k % 2) * 10 - 5)
                d.ellipse((kx - 5, ky - 4, kx + 5, ky + 4), fill=(254, 240, 138, 165))
            d.rounded_rectangle((ox + 21, cy - 6, ox + 38, cy + 6), radius=5, fill=(255, 251, 235, 252))
        return apply_warm_rim_polish(img, key)

    if key == "fry_golden_gyoza":
        for i in (-1, 0, 1):
            ox = cx + i * 58
            d.chord((ox - 31, cy - 27, ox + 31, cy + 33), 180, 360, fill=(253, 224, 71, 255), outline=(172, 78, 10), width=5)
            d.rectangle((ox - 24, cy + 2, ox + 24, cy + 9), fill=(180, 83, 9, 210))
            for pl in (-14, -5, 5, 14):
                d.line([(ox + pl, cy - 23), (ox + pl // 2, cy - 9)], fill=(194, 112, 24, 185), width=3)
        return apply_warm_rim_polish(img, key)

    if key == "fry_potato_wedges":
        for i in range(-2, 3):
            ox = cx + i * 32
            oy = cy + (i % 2) * 10
            draw_radial_disc(img, ox, oy, 17, 35, (254, 240, 138), (202, 128, 12), 255)
            d = ImageDraw.Draw(img)
            d.arc((ox - 17, oy - 35, ox + 17, oy + 35), 290, 70, fill=(132, 62, 16, 235), width=5)
        return apply_warm_rim_polish(img, key)

    if key.startswith("coat_"):
        img = add_glow(img, cx, cy, int(w * 0.35), int(h * 0.21), (r, g, b, 180), blur=10)
        d = ImageDraw.Draw(img)
        for i in range(18):
            ang = i * 0.38
            px = cx + int(math.cos(ang) * w * 0.25)
            py = cy + int(math.sin(ang) * h * 0.17)
            d.ellipse((px - 5, py - 5, px + 5, py + 5), fill=(min(255, r + 42), min(255, g + 36), min(255, b + 24), 238))
        return img

    if key == "drink_clear_cup":
        pts = [(int(w * 0.15), int(h * 0.10)), (int(w * 0.85), int(h * 0.10)), (int(w * 0.74), int(h * 0.90)), (int(w * 0.26), int(h * 0.90))]
        d.polygon(pts, fill=(224, 242, 254, 56), outline=(245, 251, 255, 242), width=6)
        d.line([(int(w * 0.24), int(h * 0.16)), (int(w * 0.31), int(h * 0.82))], fill=(255, 255, 255, 135), width=7)
        for dx, dy in [(0.30, 0.34), (0.68, 0.42), (0.36, 0.64), (0.62, 0.70), (0.50, 0.52)]:
            d.ellipse((int(w * dx) - 5, int(h * dy) - 5, int(w * dx) + 5, int(h * dy) + 5), fill=(224, 242, 254, 215))
            d.ellipse((int(w * dx) - 3, int(h * dy) - 3, int(w * dx), int(h * dy)), fill=(255, 255, 255, 240))
        return img

    if key == "drink_ice_cubes":
        for i in range(4):
            ix = int(w * (0.23 + (i % 2) * 0.28))
            iy = int(h * (0.21 + (i // 2) * 0.28))
            d.rounded_rectangle((ix, iy, ix + 42, iy + 38), radius=9, fill=(224, 242, 254, 198), outline=(255, 255, 255, 248), width=3)
            d.line([(ix + 7, iy + 7), (ix + 24, iy + 7)], fill=(255, 255, 255, 235), width=4)
        return img

    if key.startswith("liquid_"):
        ombre_map = {
            "liquid_peach_tea": ((253, 186, 116), (194, 65, 12)),
            "liquid_brown_sugar_milk": ((255, 248, 224), (112, 48, 14)),
            "liquid_berry_mint_soda": ((56, 189, 248), (67, 56, 202)),
            "liquid_kumquat_honey": ((254, 240, 138), (194, 128, 4)),
        }
        top_c, bot_c = ombre_map.get(key, ((251, 146, 60), (194, 65, 12)))
        y0, y1 = int(h * 0.14), int(h * 0.90)
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0)
            col = lerp_rgb(top_c, bot_c, t ** 0.9)
            half_w = int(w * (0.36 - t * 0.08))
            d.line([(cx - half_w, y), (cx + half_w, y)], fill=(*col, 238))
        if key == "liquid_brown_sugar_milk":
            for sx in (-26, 22):
                d.line([(cx + sx, int(h * 0.30)), (cx + sx // 2, int(h * 0.56)), (cx + sx, int(h * 0.80))], fill=(69, 26, 3, 175), width=9)
        elif key == "liquid_berry_mint_soda":
            for bx, by, br in [(-24, 0.36, 6), (18, 0.44, 5), (-10, 0.62, 7), (26, 0.68, 5), (4, 0.28, 4)]:
                d.ellipse((cx + bx - br, int(h * by) - br, cx + bx + br, int(h * by) + br), outline=(224, 242, 254, 220), width=3)
        elif key == "liquid_kumquat_honey":
            draw_radial_disc(img, cx - 16, int(h * 0.34), 18, 14, (254, 249, 195), (22, 163, 74), 235)
        d.line([(cx - int(w * 0.22), int(h * 0.20)), (cx - int(w * 0.17), int(h * 0.82))], fill=(255, 255, 255, 95), width=6)
        return img

    if key == "dtop_boba_pearls":
        for i in range(-2, 3):
            bx = cx + i * 24
            by = cy + (i % 2) * 10
            draw_radial_disc(img, bx, by, 13, 13, (92, 62, 48), (24, 18, 16), 255)
            d = ImageDraw.Draw(img)
            d.ellipse((bx - 6, by - 6, bx - 1, by - 1), fill=(255, 255, 255, 190))
        return img

    if key == "dtop_peach_slices":
        for i in (-1, 0, 1):
            px = cx + i * 32
            d.chord((px - 23, cy - 19, px + 23, cy + 21), 15, 195, fill=(251, 146, 60, 254), outline=(255, 237, 213, 240), width=4)
        return img

    d.rounded_rectangle((int(w * 0.12), int(h * 0.56), int(w * 0.88), int(h * 0.75)), radius=9, fill=(253, 230, 138, 254), outline=(217, 119, 6, 240), width=4)
    d.line([(int(w * 0.56), int(h * 0.11)), (int(w * 0.48), int(h * 0.90))], fill=(239, 68, 68, 255), width=15)
    d.line([(int(w * 0.54), int(h * 0.11)), (int(w * 0.46), int(h * 0.90))], fill=(255, 241, 242, 180), width=4)
    return img


def render_asset_webp(entry: dict[str, object]) -> Path:
    key = str(entry["key"])
    rel_path = str(entry["relativePath"])
    cat = str(entry["category"])
    w = int(entry["width"])
    h = int(entry["height"])
    tint = str(entry["tintHex"])

    out_path = PUBLIC_DIR / rel_path
    out_path.parent.mkdir(parents=True, exist_ok=True)

    scale = 2 if max(w, h) <= 512 else 1
    rw, rh = w * scale, h * scale

    if cat == "environment":
        img = render_environment(key, rw, rh, tint)
    elif cat == "customers":
        img = render_customer(key, rw, rh, tint)
    else:
        img = render_ingredient(key, rw, rh, tint)

    if scale > 1:
        img = img.resize((w, h), Image.Resampling.LANCZOS)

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
    print(f"[OK] Generated {len(entries)} textured semi-realistic RGBA .webp assets (Total: {mb:.2f} MB)")


if __name__ == "__main__":
    main()

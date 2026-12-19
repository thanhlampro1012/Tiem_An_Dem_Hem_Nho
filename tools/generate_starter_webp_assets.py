#!/usr/bin/env python3
"""
Sinh bộ 55 tệp .webp bán tả thực phân lớp chất lượng cao (khử răng cưa 2x supersampling,
đổ bóng tiếp xúc mềm, ánh đèn ấm 2700K, kênh RGBA tách nền chuẩn cho 53 sprite + 2 lớp nền toàn khung)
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
    base: Image.Image, bbox: tuple[int, int, int, int], alpha: int = 120, blur: int = 12
) -> Image.Image:
    sh = Image.new("RGBA", base.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse(bbox, fill=(14, 7, 3, alpha))
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    return Image.alpha_composite(base, sh)


def add_glow(
    base: Image.Image,
    cx: int,
    cy: int,
    rx: int,
    ry: int,
    color: tuple[int, int, int, int],
    blur: int = 18,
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
    steps: int = 18,
) -> None:
    d = ImageDraw.Draw(img)
    for i in range(steps, 0, -1):
        t = i / steps
        col = lerp_rgb(inner_rgb, outer_rgb, t)
        irx = max(1, int(rx * t))
        iry = max(1, int(ry * t))
        d.ellipse((cx - irx, cy - iry, cx + irx, cy + iry), fill=(*col, alpha))


def render_environment(key: str, w: int, h: int, tint: str) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    if key == "bg_rainy_alley":
        # Bầu trời đêm sâu xanh chàm + dãy phố hẻm sâu + mặt đường đá ướt phản chiếu Bokeh
        for y in range(h):
            t = y / max(1, h - 1)
            col = lerp_rgb((11, 18, 42), (30, 40, 68), t) if t < 0.68 else lerp_rgb((18, 25, 44), (9, 13, 25), (t - 0.68) / 0.32)
            d.line([(0, y), (w, y)], fill=(*col, 255))
        # Dãy nhà mái dốc hai bên hẻm
        d.rectangle((0, int(h * 0.12), int(w * 0.21), int(h * 0.72)), fill=(10, 15, 30, 235))
        d.rectangle((int(w * 0.21), int(h * 0.24), int(w * 0.32), int(h * 0.68)), fill=(15, 22, 42, 220))
        d.rectangle((int(w * 0.68), int(h * 0.22), int(w * 0.79), int(h * 0.68)), fill=(15, 22, 42, 220))
        d.rectangle((int(w * 0.79), int(h * 0.10), w, int(h * 0.72)), fill=(10, 15, 30, 235))
        # Cửa sổ nhỏ sáng đèn ấm trong hẻm xa
        for wx, wy in [(0.08, 0.28), (0.14, 0.38), (0.84, 0.25), (0.90, 0.40), (0.72, 0.36)]:
            d.rectangle(
                (int(w * wx), int(h * wy), int(w * wx) + 22, int(h * wy) + 30),
                fill=(251, 191, 36, 135),
            )
        # Vệt đá lát đường ướt
        road_y = int(h * 0.68)
        for row in range(6):
            ry = road_y + row * int((h - road_y) / 6)
            d.line([(0, ry), (w, ry)], fill=(148, 163, 184, 24), width=2)
        # Bokeh mềm mờ ảo + bóng phản chiếu dài xuống đường ướt
        bokeh_specs = [
            (0.24, 0.34, 62, (56, 189, 248, 105)),
            (0.34, 0.42, 48, (244, 114, 182, 105)),
            (0.72, 0.34, 60, (251, 191, 36, 105)),
            (0.63, 0.44, 44, (129, 140, 248, 110)),
        ]
        for bx, by, br, col in bokeh_specs:
            img = add_glow(img, int(w * bx), int(h * by), br, br, col, blur=24)
            img = add_glow(img, int(w * bx), int(h * 0.82), int(br * 0.5), int(h * 0.14), (*col[:3], 62), blur=18)
        return img

    if key == "mid_wooden_stall":
        # Khung cột gỗ tuyết tùng & mái hiên quán có vân gỗ ấm (giữa trong suốt)
        pillar_w = int(w * 0.075)
        roof_h = int(h * 0.10)
        for x in range(pillar_w):
            c = lerp_rgb((38, 22, 12), (76, 44, 24), x / max(1, pillar_w))
            d.line([(x, 0), (x, int(h * 0.68))], fill=(*c, 255))
            d.line([(w - 1 - x, 0), (w - 1 - x, int(h * 0.68))], fill=(*c, 255))
        for y in range(roof_h):
            c = lerp_rgb((34, 19, 10), (74, 43, 23), y / max(1, roof_h))
            d.line([(0, y), (w, y)], fill=(*c, 255))
        # Đường viền đồng ấm chạy dưới mái hiên
        d.rectangle((0, roof_h - 4, w, roof_h), fill=(217, 119, 6, 180))
        return img

    if key == "fg_wood_counter":
        # Mặt quầy gỗ tuyết tùng vân tự nhiên + cạnh sáng đèn 2700K
        for y in range(h):
            t = y / max(1, h - 1)
            col = lerp_rgb((132, 78, 41), (48, 26, 13), t)
            d.line([(0, y), (w, y)], fill=(*col, 255))
        for row in range(1, 14):
            gy = int((h / 14) * row)
            pts = [(x, gy + int(math.sin(x * 0.015 + row) * 3)) for x in range(0, w + 32, 32)]
            d.line(pts, fill=(36, 19, 9, 85), width=2)
        d.rectangle((0, 0, w, 6), fill=(254, 240, 138, 120))
        img = add_glow(img, w // 2, int(h * 0.35), int(w * 0.32), int(h * 0.45), (251, 146, 60, 48), blur=36)
        return img

    if key == "decor_lantern_silk":
        img = add_glow(img, w // 2, int(h * 0.52), int(w * 0.34), int(h * 0.36), (251, 191, 36, 95), blur=20)
        d = ImageDraw.Draw(img)
        d.line([(w // 2, int(h * 0.08)), (w // 2, int(h * 0.24))], fill=(253, 230, 138, 255), width=6)
        draw_radial_disc(img, w // 2, int(h * 0.52), int(w * 0.28), int(h * 0.28), (254, 240, 138), (185, 28, 28), 248)
        d = ImageDraw.Draw(img)
        # Khung nan tre của đèn lồng Hội An
        for dx in (-0.15, 0.0, 0.15):
            d.arc(
                (int(w * (0.22 + dx)), int(h * 0.24), int(w * (0.78 + dx)), int(h * 0.80)),
                0,
                360,
                fill=(127, 29, 29, 135),
                width=3,
            )
        d.rounded_rectangle((int(w * 0.36), int(h * 0.21), int(w * 0.64), int(h * 0.27)), radius=6, fill=(41, 24, 14, 255))
        d.rounded_rectangle((int(w * 0.36), int(h * 0.77), int(w * 0.64), int(h * 0.83)), radius=6, fill=(41, 24, 14, 255))
        for tx in (-8, 0, 8):
            d.line([(w // 2 + tx, int(h * 0.83)), (w // 2 + tx, int(h * 0.94))], fill=(245, 158, 11, 245), width=4)
        return img

    if key == "decor_noren_curtain":
        # 4 tấm rèm Noren vải chàm thêu họa tiết sóng Seigaiha
        flap_w = int((w - 60) / 4)
        for i in range(4):
            x0 = 20 + i * (flap_w + 8)
            x1 = x0 + flap_w - 4
            y0, y1 = int(h * 0.12), int(h * 0.88)
            d.rounded_rectangle((x0, y0, x1, y1), radius=8, fill=(28, 53, 128, 242), outline=(147, 197, 253, 120), width=3)
            cx = (x0 + x1) // 2
            cy = int(h * 0.62)
            for rad in (16, 26, 36):
                d.arc((cx - rad, cy - rad, cx + rad, cy + rad), 185, 355, fill=(254, 243, 199, 175), width=3)
        d.line([(16, int(h * 0.12)), (w - 16, int(h * 0.12))], fill=(120, 53, 15, 255), width=10)
        return img

    if key == "decor_calico_cat":
        img = add_soft_shadow(img, (int(w * 0.16), int(h * 0.62), int(w * 0.84), int(h * 0.88)), 115, 10)
        d = ImageDraw.Draw(img)
        # Đệm đỏ ấm
        d.ellipse((int(w * 0.14), int(h * 0.60), int(w * 0.86), int(h * 0.86)), fill=(153, 27, 27, 245), outline=(251, 191, 36, 170), width=4)
        # Thân mèo tam thể cuộn tròn
        d.ellipse((int(w * 0.22), int(h * 0.34), int(w * 0.80), int(h * 0.76)), fill=(255, 251, 235, 255))
        d.ellipse((int(w * 0.28), int(h * 0.38), int(w * 0.54), int(h * 0.62)), fill=(234, 88, 12, 245))
        d.ellipse((int(w * 0.56), int(h * 0.40), int(w * 0.76), int(h * 0.60)), fill=(41, 37, 36, 240))
        # Đầu mèo & 2 tai nhọn
        d.ellipse((int(w * 0.20), int(h * 0.30), int(w * 0.48), int(h * 0.58)), fill=(255, 251, 235, 255))
        d.polygon([(int(w * 0.23), int(h * 0.36)), (int(w * 0.27), int(h * 0.19)), (int(w * 0.34), int(h * 0.32))], fill=(234, 88, 12, 255))
        d.polygon([(int(w * 0.36), int(h * 0.32)), (int(w * 0.43), int(h * 0.19)), (int(w * 0.46), int(h * 0.36))], fill=(41, 37, 36, 255))
        # Mắt ngủ êm dịu
        d.arc((int(w * 0.26), int(h * 0.42), int(w * 0.33), int(h * 0.47)), 10, 170, fill=(41, 37, 36, 255), width=4)
        d.arc((int(w * 0.36), int(h * 0.42), int(w * 0.43), int(h * 0.47)), 10, 170, fill=(41, 37, 36, 255), width=4)
        return img

    if key == "decor_lofi_radio":
        img = add_soft_shadow(img, (int(w * 0.14), int(h * 0.72), int(w * 0.86), int(h * 0.88)), 110, 10)
        d = ImageDraw.Draw(img)
        d.line([(int(w * 0.76), int(h * 0.32)), (int(w * 0.88), int(h * 0.10))], fill=(212, 212, 216, 240), width=5)
        d.rounded_rectangle((int(w * 0.14), int(h * 0.28), int(w * 0.86), int(h * 0.80)), radius=20, fill=(120, 53, 15, 255), outline=(217, 119, 6, 235), width=5)
        # Bảng tần số phát sáng vàng đèn điện tử
        d.rounded_rectangle((int(w * 0.20), int(h * 0.36), int(w * 0.56), int(h * 0.52)), radius=8, fill=(254, 240, 138, 245), outline=(146, 64, 14, 255), width=3)
        d.line([(int(w * 0.38), int(h * 0.37)), (int(w * 0.38), int(h * 0.51))], fill=(220, 38, 38, 255), width=4)
        # Lưới loa đồng cổ
        for sy in range(int(h * 0.38), int(h * 0.72), 10):
            d.line([(int(w * 0.62), sy), (int(w * 0.80), sy)], fill=(69, 26, 3, 220), width=4)
        # 2 núm vặn cổ điển
        for kx in (0.28, 0.46):
            d.ellipse((int(w * kx) - 14, int(h * 0.62) - 14, int(w * kx) + 14, int(h * 0.62) + 14), fill=(217, 119, 6, 255), outline=(254, 243, 199, 230), width=3)
        return img

    if key == "decor_bonsai_pine":
        img = add_soft_shadow(img, (int(w * 0.22), int(h * 0.78), int(w * 0.78), int(h * 0.92)), 110, 10)
        d = ImageDraw.Draw(img)
        # Chậu gốm xanh men rạn
        d.polygon([(int(w * 0.24), int(h * 0.68)), (int(w * 0.76), int(h * 0.68)), (int(w * 0.68), int(h * 0.86)), (int(w * 0.32), int(h * 0.86))], fill=(30, 64, 175, 255), outline=(147, 197, 253, 180), width=4)
        # Thân tùng uốn lượn
        d.line([(int(w * 0.50), int(h * 0.68)), (int(w * 0.40), int(h * 0.50)), (int(w * 0.56), int(h * 0.34))], fill=(104, 62, 34, 255), width=18)
        # 3 tán lá tùng la hán nhiều lớp xanh sâu & highlight sáng
        for cx, cy, rx, ry in [(0.34, 0.45, 0.18, 0.11), (0.64, 0.40, 0.19, 0.12), (0.50, 0.26, 0.22, 0.13)]:
            draw_radial_disc(img, int(w * cx), int(h * cy), int(w * rx), int(h * ry), (74, 222, 128), (20, 83, 45), 248)
        return img

    if key == "decor_spice_shelf":
        img = add_soft_shadow(img, (int(w * 0.12), int(h * 0.76), int(w * 0.88), int(h * 0.88)), 105, 10)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((int(w * 0.10), int(h * 0.70), int(w * 0.90), int(h * 0.80)), radius=8, fill=(104, 62, 34, 255))
        # 3 lọ gia vị + đồng hồ đo nhiệt đồng cổ
        jars = [(0.22, (220, 38, 38)), (0.40, (234, 179, 8)), (0.58, (22, 163, 74))]
        for jx, col in jars:
            x0, x1 = int(w * jx) - 20, int(w * jx) + 20
            d.rounded_rectangle((x0, int(h * 0.32), x1, int(h * 0.70)), radius=10, fill=(*col, 240), outline=(254, 243, 199, 180), width=3)
            d.rectangle((x0 + 4, int(h * 0.24), x1 - 4, int(h * 0.33)), fill=(120, 53, 15, 255))
        draw_radial_disc(img, int(w * 0.78), int(h * 0.50), 28, 28, (254, 249, 195), (180, 83, 9), 255)
        d = ImageDraw.Draw(img)
        d.line([(int(w * 0.78), int(h * 0.50)), (int(w * 0.82), int(h * 0.42))], fill=(220, 38, 38, 255), width=4)
        return img

    if key == "decor_brass_fan":
        img = add_soft_shadow(img, (int(w * 0.24), int(h * 0.80), int(w * 0.76), int(h * 0.92)), 110, 10)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((int(w * 0.30), int(h * 0.76), int(w * 0.70), int(h * 0.88)), radius=10, fill=(120, 53, 15, 255), outline=(245, 158, 11, 220), width=3)
        d.rectangle((int(w * 0.46), int(h * 0.56), int(w * 0.54), int(h * 0.78)), fill=(180, 83, 9, 255))
        cx, cy, rad = w // 2, int(h * 0.44), int(w * 0.30)
        d.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(251, 191, 36, 45), outline=(217, 119, 6, 255), width=6)
        for deg in (20, 140, 260):
            a = math.radians(deg)
            px = cx + int(math.cos(a) * rad * 0.46)
            py = cy + int(math.sin(a) * rad * 0.46)
            d.ellipse((px - 26, py - 18, px + 26, py + 18), fill=(245, 158, 11, 220), outline=(254, 240, 138, 200), width=2)
        d.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=(120, 53, 15, 255), outline=(254, 240, 138, 255), width=3)
        return img

    if key == "decor_lucky_cat":
        img = add_soft_shadow(img, (int(w * 0.22), int(h * 0.78), int(w * 0.78), int(h * 0.92)), 110, 10)
        d = ImageDraw.Draw(img)
        draw_radial_disc(img, w // 2, int(h * 0.62), int(w * 0.26), int(h * 0.26), (255, 251, 235), (229, 214, 190), 255)
        draw_radial_disc(img, w // 2, int(h * 0.36), int(w * 0.21), int(h * 0.19), (255, 251, 235), (235, 222, 198), 255)
        d = ImageDraw.Draw(img)
        d.polygon([(int(w * 0.32), int(h * 0.26)), (int(w * 0.35), int(h * 0.11)), (int(w * 0.45), int(h * 0.22))], fill=(254, 243, 199, 255), outline=(220, 38, 38, 240), width=4)
        d.polygon([(int(w * 0.68), int(h * 0.26)), (int(w * 0.65), int(h * 0.11)), (int(w * 0.55), int(h * 0.22))], fill=(254, 243, 199, 255), outline=(220, 38, 38, 240), width=4)
        # Tay vẫy & đồng xu vàng Koban
        d.ellipse((int(w * 0.18), int(h * 0.26), int(w * 0.34), int(h * 0.50)), fill=(255, 251, 235, 255), outline=(217, 119, 6, 220), width=4)
        d.rectangle((int(w * 0.32), int(h * 0.49), int(w * 0.68), int(h * 0.55)), fill=(220, 38, 38, 255))
        d.ellipse((int(w * 0.42), int(h * 0.56), int(w * 0.58), int(h * 0.76)), fill=(250, 204, 21, 255), outline=(180, 83, 9, 255), width=4)
        d.arc((int(w * 0.38), int(h * 0.33), int(w * 0.46), int(h * 0.39)), 190, 350, fill=(41, 37, 36, 255), width=4)
        d.arc((int(w * 0.54), int(h * 0.33), int(w * 0.62), int(h * 0.39)), 190, 350, fill=(41, 37, 36, 255), width=4)
        return img

    # prop_combo_tray — Khay gỗ phục vụ Combo ấm cúng
    img = add_soft_shadow(img, (int(w * 0.08), int(h * 0.24), int(w * 0.92), int(h * 0.88)), 125, 12)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((int(w * 0.08), int(h * 0.18), int(w * 0.92), int(h * 0.82)), radius=24, fill=(118, 68, 34, 252), outline=(217, 119, 6, 230), width=6)
    d.rounded_rectangle((int(w * 0.13), int(h * 0.26), int(w * 0.87), int(h * 0.74)), radius=14, fill=(92, 52, 24, 245))
    return img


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
    img = add_soft_shadow(img, (int(w * 0.14), int(h * 0.44), int(w * 0.86), int(h * 0.96)), 115, 14)
    d = ImageDraw.Draw(img)

    # Thân áo khoác có chiều sâu chuyển sắc
    d.pieslice((int(w * 0.12), int(h * 0.46), int(w * 0.88), int(h * 1.18)), 180, 360, fill=(*coat_rgb, 250))
    # Cổ áo / khăn choàng điểm nhấn
    d.ellipse((int(w * 0.34), int(h * 0.46), int(w * 0.66), int(h * 0.59)), fill=(*accent_rgb, 245))
    # Cổ & gương mặt bán tả thực ấm 2700K
    d.rectangle((int(w * 0.43), int(h * 0.40), int(w * 0.57), int(h * 0.52)), fill=(235, 190, 158, 255))
    draw_radial_disc(img, w // 2, int(h * 0.32), int(w * 0.19), int(h * 0.18), (253, 232, 210), (229, 178, 142), 255)
    d = ImageDraw.Draw(img)

    # Mái tóc + phụ kiện riêng của từng vị khách
    if accessory == "bun":
        d.ellipse((int(w * 0.39), int(h * 0.06), int(w * 0.61), int(h * 0.19)), fill=(*hair_rgb, 255))
    d.chord((int(w * 0.29), int(h * 0.12), int(w * 0.71), int(h * 0.36)), 172, 8, fill=(*hair_rgb, 255))

    if accessory == "cap":
        d.chord((int(w * 0.28), int(h * 0.10), int(w * 0.72), int(h * 0.28)), 180, 360, fill=(23, 37, 84, 255))
        d.rectangle((int(w * 0.26), int(h * 0.19), int(w * 0.74), int(h * 0.23)), fill=(30, 58, 138, 255))
    elif accessory == "beret":
        d.ellipse((int(w * 0.24), int(h * 0.09), int(w * 0.74), int(h * 0.22)), fill=(153, 27, 27, 250))
    elif accessory == "headphones":
        d.arc((int(w * 0.24), int(h * 0.10), int(w * 0.76), int(h * 0.42)), 180, 360, fill=(244, 114, 182, 255), width=10)
        d.rounded_rectangle((int(w * 0.22), int(h * 0.27), int(w * 0.31), int(h * 0.40)), radius=10, fill=(236, 72, 153, 255))
        d.rounded_rectangle((int(w * 0.69), int(h * 0.27), int(w * 0.78), int(h * 0.40)), radius=10, fill=(236, 72, 153, 255))
    elif accessory == "scarf":
        d.rounded_rectangle((int(w * 0.30), int(h * 0.47), int(w * 0.70), int(h * 0.56)), radius=12, fill=(199, 210, 254, 245))

    # Đôi mắt sáng có ánh phản chiếu đèn lồng + nụ cười ấm
    ey = int(h * 0.33)
    for ex in (int(w * 0.42), int(w * 0.58)):
        d.ellipse((ex - 7, ey - 7, ex + 7, ey + 7), fill=(35, 25, 20, 255))
        d.ellipse((ex - 4, ey - 5, ex, ey - 1), fill=(254, 243, 199, 245))
        if accessory == "glasses":
            d.ellipse((ex - 15, ey - 13, ex + 15, ey + 13), outline=(253, 230, 138, 220), width=3)
    if accessory == "glasses":
        d.line([(int(w * 0.46), ey), (int(w * 0.54), ey)], fill=(253, 230, 138, 220), width=3)
    if accessory == "mustache":
        d.arc((int(w * 0.40), int(h * 0.38), int(w * 0.50), int(h * 0.43)), 180, 360, fill=(*hair_rgb, 255), width=5)
        d.arc((int(w * 0.50), int(h * 0.38), int(w * 0.60), int(h * 0.43)), 180, 360, fill=(*hair_rgb, 255), width=5)
    d.arc((int(w * 0.44), int(h * 0.37), int(w * 0.56), int(h * 0.44)), 15, 165, fill=(124, 45, 18, 255), width=4)
    return img


def render_ingredient(key: str, w: int, h: int, tint: str) -> Image.Image:
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    cx, cy = w // 2, h // 2
    r, g, b, _ = hex_to_rgba(tint, 255)

    # --- TRẠM 1: MÌ / PHỞ / RAMEN ---
    if key == "noodle_bowl_ceramic":
        img = add_soft_shadow(img, (int(w * 0.10), int(h * 0.16), int(w * 0.90), int(h * 0.92)), 135, 14)
        draw_radial_disc(img, cx, cy, int(w * 0.42), int(h * 0.42), (62, 52, 46), (24, 20, 18), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.08), int(h * 0.08), int(w * 0.92), int(h * 0.92)), outline=(214, 163, 84, 255), width=9)
        return img

    if key.startswith("broth_"):
        inner = (254, 240, 138) if key == "broth_bone_clear" else (248, 113, 113) if key == "broth_spicy_red" else (253, 230, 138)
        outer = (180, 120, 12) if key == "broth_bone_clear" else (153, 27, 27) if key == "broth_spicy_red" else (180, 83, 9)
        draw_radial_disc(img, cx, cy, int(w * 0.41), int(h * 0.41), inner, outer, 218)
        d = ImageDraw.Draw(img)
        for i in range(7):
            ang = i * 0.9
            ox = cx + int(math.cos(ang) * w * 0.22)
            oy = cy + int(math.sin(ang) * h * 0.20)
            col = (254, 202, 202, 165) if key == "broth_spicy_red" else (255, 251, 235, 135)
            d.ellipse((ox - 7, oy - 5, ox + 7, oy + 5), fill=col)
        return img

    if key.startswith("noodle_base_"):
        strand_col = (248, 250, 252, 240) if key == "noodle_base_pho" else (254, 249, 195, 210) if key == "noodle_base_glass" else (250, 204, 21, 245)
        line_w = 10 if key == "noodle_base_pho" else 6
        for i in range(-4, 5):
            off = i * 12
            d.arc((int(w * 0.16) + off, int(h * 0.20), int(w * 0.84) + off, int(h * 0.80)), 25, 165, fill=strand_col, width=line_w)
            d.arc((int(w * 0.20), int(h * 0.24) + off // 2, int(w * 0.80), int(h * 0.78) + off // 2), 200, 340, fill=strand_col, width=line_w)
        return img

    if key == "top_chashu_pork":
        for i in range(3):
            ox = int(w * (0.34 + i * 0.14))
            oy = int(h * (0.42 + i * 0.08))
            draw_radial_disc(img, ox, oy, int(w * 0.22), int(h * 0.15), (217, 119, 6), (124, 45, 18), 250)
            d = ImageDraw.Draw(img)
            d.ellipse((ox - int(w * 0.22), oy - int(h * 0.15), ox + int(w * 0.22), oy + int(h * 0.15)), outline=(254, 215, 170, 220), width=4)
        return img

    if key == "top_soft_egg":
        img = add_soft_shadow(img, (int(w * 0.18), int(h * 0.22), int(w * 0.82), int(h * 0.84)), 110, 8)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.16), int(h * 0.20), int(w * 0.84), int(h * 0.80)), fill=(255, 251, 235, 255), outline=(214, 163, 84, 220), width=4)
        draw_radial_disc(img, cx, cy, int(w * 0.18), int(h * 0.18), (254, 240, 138), (234, 88, 12), 255)
        d = ImageDraw.Draw(img)
        d.ellipse((cx - 10, cy - 10, cx - 2, cy - 2), fill=(255, 255, 255, 220))
        return img

    if key == "top_red_shrimp":
        d.arc((int(w * 0.18), int(h * 0.18), int(w * 0.82), int(h * 0.82)), 30, 250, fill=(251, 113, 133, 252), width=24)
        d.arc((int(w * 0.22), int(h * 0.22), int(w * 0.78), int(h * 0.78)), 45, 235, fill=(255, 228, 230, 210), width=6)
        return img

    if key == "top_scallion_herbs":
        for i in range(12):
            ang = i * 0.55
            dist = (0.12 + (i % 3) * 0.11) * w
            sx = cx + int(math.cos(ang) * dist)
            sy = cy + int(math.sin(ang) * dist * 0.85)
            d.ellipse((sx - 10, sy - 10, sx + 10, sy + 10), fill=(34, 197, 94, 245))
            d.ellipse((sx - 4, sy - 4, sx + 4, sy + 4), fill=(220, 252, 231, 235))
        return img

    # --- TRẠM 2: VỈ NƯỚNG THAN HỒNG ---
    if key == "grill_grate_charcoal":
        d.rounded_rectangle((int(w * 0.08), int(h * 0.14), int(w * 0.92), int(h * 0.86)), radius=18, fill=(28, 25, 23, 252))
        draw_radial_disc(img, cx, cy, int(w * 0.36), int(h * 0.28), (251, 146, 60), (127, 29, 29), 240)
        d = ImageDraw.Draw(img)
        for gx in range(int(w * 0.14), int(w * 0.88), 24):
            d.line([(gx, int(h * 0.16)), (gx, int(h * 0.84))], fill=(120, 113, 108, 245), width=5)
        return img

    if key in ("grill_pork_skewer", "grill_beef_mushroom"):
        d.line([(int(w * 0.08), cy), (int(w * 0.92), cy)], fill=(253, 230, 138, 255), width=7)
        for i in range(-2, 3):
            mx = cx + i * 32
            if key == "grill_beef_mushroom":
                d.rounded_rectangle((mx - 8, cy - 34, mx + 8, cy + 34), radius=6, fill=(254, 243, 199, 248))
                draw_radial_disc(img, mx, cy, 17, 22, (153, 27, 27), (90, 28, 18), 252)
            else:
                draw_radial_disc(img, mx, cy, 19, 25, (234, 88, 12), (146, 52, 18), 252)
        return img

    if key == "grill_garlic_bread":
        img = add_soft_shadow(img, (int(w * 0.12), int(h * 0.24), int(w * 0.88), int(h * 0.84)), 110, 10)
        draw_radial_disc(img, cx, cy, int(w * 0.38), int(h * 0.28), (254, 240, 138), (202, 138, 4), 255)
        d = ImageDraw.Draw(img)
        for sx in (-44, -14, 16, 46):
            d.line([(cx + sx - 8, cy - 16), (cx + sx + 8, cy + 16)], fill=(146, 64, 14, 165), width=5)
        return img

    if key.startswith("glaze_"):
        img = add_glow(img, cx, cy, int(w * 0.34), int(h * 0.18), (r, g, b, 155), blur=8)
        d = ImageDraw.Draw(img)
        d.ellipse((int(w * 0.22), int(h * 0.34), int(w * 0.62), int(h * 0.44)), fill=(255, 251, 235, 165))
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

    # --- TRẠM 3: CHẢO CHIÊN GIÒN ---
    if key == "fryer_oil_vat":
        d.rounded_rectangle((int(w * 0.08), int(h * 0.12), int(w * 0.92), int(h * 0.88)), radius=18, fill=(82, 82, 91, 255), outline=(212, 212, 216, 200), width=5)
        draw_radial_disc(img, cx, cy, int(w * 0.37), int(h * 0.31), (250, 204, 21), (180, 83, 9), 250)
        return img

    if key == "fry_crispy_chicken":
        for i in (-1, 0, 1):
            ox = cx + i * 54
            draw_radial_disc(img, ox, cy, 30, 24, (251, 191, 36), (180, 83, 9), 252)
            d = ImageDraw.Draw(img)
            d.rounded_rectangle((ox + 20, cy - 6, ox + 36, cy + 6), radius=4, fill=(255, 251, 235, 250))
        return img

    if key == "fry_golden_gyoza":
        for i in (-1, 0, 1):
            ox = cx + i * 58
            d.chord((ox - 30, cy - 26, ox + 30, cy + 32), 180, 360, fill=(250, 204, 21, 252), outline=(180, 83, 9, 255), width=4)
        return img

    if key == "fry_potato_wedges":
        for i in range(-2, 3):
            ox = cx + i * 32
            oy = cy + (i % 2) * 10
            d.ellipse((ox - 16, oy - 34, ox + 16, oy + 34), fill=(250, 204, 21, 252), outline=(180, 83, 9, 240), width=3)
        return img

    if key.startswith("coat_"):
        img = add_glow(img, cx, cy, int(w * 0.34), int(h * 0.20), (r, g, b, 165), blur=10)
        d = ImageDraw.Draw(img)
        for i in range(14):
            ang = i * 0.45
            px = cx + int(math.cos(ang) * w * 0.24)
            py = cy + int(math.sin(ang) * h * 0.16)
            d.ellipse((px - 4, py - 4, px + 4, py + 4), fill=(min(255, r + 40), min(255, g + 35), min(255, b + 20), 230))
        return img

    # --- TRẠM 4: QUẦY PHA NƯỚC ---
    if key == "drink_clear_cup":
        pts = [(int(w * 0.16), int(h * 0.10)), (int(w * 0.84), int(h * 0.10)), (int(w * 0.74), int(h * 0.90)), (int(w * 0.26), int(h * 0.90))]
        d.polygon(pts, fill=(224, 242, 254, 48), outline=(240, 249, 255, 235), width=6)
        # Giọt sương lạnh ngoài thành ly
        for dx, dy in [(0.30, 0.34), (0.68, 0.42), (0.36, 0.64), (0.62, 0.70)]:
            d.ellipse((int(w * dx) - 4, int(h * dy) - 4, int(w * dx) + 4, int(h * dy) + 4), fill=(224, 242, 254, 195))
        return img

    if key == "drink_ice_cubes":
        for i in range(4):
            ix = int(w * (0.24 + (i % 2) * 0.28))
            iy = int(h * (0.22 + (i // 2) * 0.28))
            d.rounded_rectangle((ix, iy, ix + 40, iy + 36), radius=8, fill=(224, 242, 254, 185), outline=(255, 255, 255, 240), width=3)
        return img

    if key.startswith("liquid_"):
        ombre_map = {
            "liquid_peach_tea": ((251, 146, 60), (194, 65, 12)),
            "liquid_brown_sugar_milk": ((254, 243, 199), (120, 53, 15)),
            "liquid_berry_mint_soda": ((56, 189, 248), (79, 70, 229)),
            "liquid_kumquat_honey": ((253, 224, 71), (202, 138, 4)),
        }
        top_c, bot_c = ombre_map.get(key, ((251, 146, 60), (194, 65, 12)))
        y0, y1 = int(h * 0.14), int(h * 0.90)
        for y in range(y0, y1):
            t = (y - y0) / max(1, y1 - y0)
            col = lerp_rgb(top_c, bot_c, t)
            half_w = int(w * (0.36 - t * 0.08))
            d.line([(cx - half_w, y), (cx + half_w, y)], fill=(*col, 232))
        return img

    if key == "dtop_boba_pearls":
        for i in range(-2, 3):
            bx = cx + i * 24
            by = cy + (i % 2) * 10
            d.ellipse((bx - 12, by - 12, bx + 12, by + 12), fill=(41, 37, 36, 255))
            d.ellipse((bx - 6, by - 6, bx - 1, by - 1), fill=(255, 255, 255, 155))
        return img

    if key == "dtop_peach_slices":
        for i in (-1, 0, 1):
            px = cx + i * 32
            d.chord((px - 22, cy - 18, px + 22, cy + 20), 15, 195, fill=(251, 146, 60, 252), outline=(255, 237, 213, 230), width=3)
        return img

    # drink_sealed_lid
    d.rounded_rectangle((int(w * 0.12), int(h * 0.56), int(w * 0.88), int(h * 0.74)), radius=8, fill=(253, 230, 138, 252), outline=(217, 119, 6, 235), width=4)
    d.line([(int(w * 0.56), int(h * 0.12)), (int(w * 0.48), int(h * 0.90))], fill=(239, 68, 68, 255), width=14)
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

    # Khử răng cưa 2x supersampling cho toàn bộ sprite kích thước <= 512px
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
    print(f"[OK] Generated {len(entries)} layered semi-realistic RGBA .webp assets in public/assets/ (Total: {mb:.2f} MB)")


if __name__ == "__main__":
    main()

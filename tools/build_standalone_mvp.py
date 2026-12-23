#!/usr/bin/env python3
"""
Đóng gói bản chạy ngay một chạm PLAY_NOW_MVP.html ở thư mục gốc (mở thẳng bằng trình duyệt, không cần server).
Vite gom JS, CSS và phông chữ thành một khối rồi nhúng hết vào một file HTML.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DIST_STANDALONE_DIR = PROJECT_ROOT / "dist_standalone"
DIST_STANDALONE_ASSETS = DIST_STANDALONE_DIR / "assets"
INDEX_HTML = PROJECT_ROOT / "index.html"
PLAY_NOW_HTML = PROJECT_ROOT / "PLAY_NOW_MVP.html"


def build_standalone_bundle_text() -> tuple[str, str, str]:
    """Chạy `vite build` với VITE_STANDALONE=1 để xuất 1 bundle JS + CSS duy nhất, đọc xong dọn dist_standalone/."""
    npx_bin = "npx.cmd" if os.name == "nt" else "npx"
    env = os.environ.copy()
    env["VITE_STANDALONE"] = "1"
    if DIST_STANDALONE_DIR.exists():
        shutil.rmtree(DIST_STANDALONE_DIR, ignore_errors=True)
    res = subprocess.run(
        [npx_bin, "vite", "build"],
        cwd=str(PROJECT_ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise RuntimeError(f"Standalone Vite build failed:\n{res.stdout}\n{res.stderr}")

    built_js = sorted(
        DIST_STANDALONE_ASSETS.glob("index-*.js"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    built_css = sorted(
        DIST_STANDALONE_ASSETS.glob("index-*.css"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    if not built_js:
        raise FileNotFoundError(f"No standalone Vite JS bundle found in {DIST_STANDALONE_ASSETS}")

    js_name = built_js[0].name
    js_text = built_js[0].read_text(encoding="utf-8")
    css_name = built_css[0].name if built_css else ""
    css_text = built_css[0].read_text(encoding="utf-8") if built_css else ""
    shutil.rmtree(DIST_STANDALONE_DIR, ignore_errors=True)

    if re.search(r"^\s*import\s+.*from\s+['\"]\./", js_text, flags=re.MULTILINE):
        raise RuntimeError("Standalone JS bundle unexpectedly contains relative ES imports!")
    return js_text, css_text, f"{js_name}{', ' + css_name if css_name else ''}"


def main() -> None:
    # Nhúng trọn bộ bundle Three.js 3D & CSS production từ Vite vào PLAY_NOW_MVP.html chạy trực tiếp 1 chạm
    raw_js, raw_css, bundle_label = build_standalone_bundle_text()
    vite_js = raw_js.replace("</script", "<\\/script")
    full_bundle_js = (
        "/* AUTO-GENERATED 3D STANDALONE BUNDLE BY tools/build_standalone_mvp.py */\n"
        "(function () {\n'use strict';\n"
        + vite_js
        + "\n})();\n"
    )

    html_src = INDEX_HTML.read_text(encoding="utf-8")
    standalone_html = html_src.replace('<link rel="manifest" href="./manifest.webmanifest" />', "")
    if raw_css:
        vite_css = raw_css.replace("</style", "<\\/style")
        if "</head>" not in standalone_html:
            raise RuntimeError("Could not find </head> in index.html")
        standalone_html = standalone_html.replace("</head>", f"  <style>\n{vite_css}\n  </style>\n</head>", 1)
    script_tag = '<script type="module" src="/src/main.ts"></script>'
    if script_tag not in standalone_html:
        raise RuntimeError('Could not find <script type="module" src="/src/main.ts"></script> in index.html')

    standalone_html = standalone_html.replace(script_tag, f"<script>\n{full_bundle_js}\n</script>")
    PLAY_NOW_HTML.write_text(standalone_html, encoding="utf-8")
    size_kb = PLAY_NOW_HTML.stat().st_size / 1024
    print(f"[OK] Built PLAY_NOW_MVP.html ({size_kb:.1f} KB, from {bundle_label})")


if __name__ == "__main__":
    main()

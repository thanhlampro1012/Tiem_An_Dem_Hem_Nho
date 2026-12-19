#!/usr/bin/env python3
"""
Biên dịch đồng bộ mã nguồn TypeScript nghiêm ngặt từ src/ thành:
1. Các module chuẩn ES2022 (.mjs) trong tools/.compiled_esm/ để Node.js chạy kiểm thử giả lập 1.500 đơn hàng.
2. Bản chạy ngay 1 chạm PLAY_NOW_MVP.html ở thư mục gốc (mở thẳng bằng trình duyệt không cần cài server).
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = PROJECT_ROOT / "src"
DIST_STANDALONE_DIR = PROJECT_ROOT / "dist_standalone"
DIST_STANDALONE_ASSETS = DIST_STANDALONE_DIR / "assets"
COMPILED_DIR = PROJECT_ROOT / "tools" / ".compiled_esm"
INDEX_HTML = PROJECT_ROOT / "index.html"
PLAY_NOW_HTML = PROJECT_ROOT / "PLAY_NOW_MVP.html"

PURE_CORE_MODULES = [
    "types/game.ts",
    "data/AssetManifest.ts",
    "data/RecipesConfig.ts",
    "data/CustomersStoryConfig.ts",
    "data/DecorUpgradesConfig.ts",
    "data/NightEventsConfig.ts",
    "data/I18n.ts",
    "data/Regulars.ts",
    "state/GameCore.ts",
    "state/SaveManager.ts",
    "platform/PlatformBridge.ts",
    "audio/ProceduralAsmrAudio.ts",
]


def consume_return_type(src: str, start_idx: int) -> int:
    """
    Đọc qua kiểu trả về sau dấu `:` của chữ ký hàm cho đến khi gặp `{` mở thân hàm hoặc `=>` của arrow function.
    Hỗ trợ đầy đủ cả kiểu trả về object nhiều dòng `): { a: number; b: boolean } {`.
    """
    n = len(src)
    i = start_idx
    while i < n and src[i] in " \t\r\n":
        i += 1

    brace = 0
    bracket = 0
    paren = 0
    angle = 0

    while i < n:
        ch = src[i]
        if ch in ("'", '"', "`"):
            quote = ch
            i += 1
            while i < n and src[i] != quote:
                if src[i] == "\\":
                    i += 2
                else:
                    i += 1
            i += 1
            continue

        if src[i : i + 2] == "=>":
            if brace == 0 and bracket == 0 and paren == 0 and angle == 0:
                return i
            i += 2
            continue

        if ch == "{":
            if brace == 0 and bracket == 0 and paren == 0 and angle == 0:
                # Kiểm tra xem `{` này là thân hàm hay là inline object return type `{ a: number } {`
                # Dò tới dấu `}` đóng tương ứng của `{` này, rồi xem phía sau (bỏ qua khoảng trắng, `[]`, `| ...`) có dấu `{` thân hàm hoặc `=>` không
                probe = i + 1
                d = 1
                while probe < n and d > 0:
                    if src[probe] in ("'", '"', "`"):
                        q = src[probe]
                        probe += 1
                        while probe < n and src[probe] != q:
                            probe += 2 if src[probe] == "\\" else 1
                        probe += 1
                        continue
                    if src[probe] == "{":
                        d += 1
                    elif src[probe] == "}":
                        d -= 1
                    probe += 1
                after = probe
                while after < n and src[after] in " \t\r\n[]":
                    after += 1
                if after < n and (src[after] == "{" or src[after : after + 2] == "=>"):
                    # Đây là inline object return type! Nhảy qua nó tới `after`
                    i = after
                    continue
                return i
            brace += 1
        elif ch == "}":
            if brace > 0:
                brace -= 1
        elif ch == "[":
            bracket += 1
        elif ch == "]":
            if bracket > 0:
                bracket -= 1
        elif ch == "(":
            paren += 1
        elif ch == ")":
            if paren > 0:
                paren -= 1
        elif ch == "<":
            angle += 1
        elif ch == ">":
            if angle > 0:
                angle -= 1

        i += 1
    return i


def consume_balanced_type(src: str, start_idx: int, stop_chars: set[str]) -> int:
    n = len(src)
    i = start_idx
    brace = 0
    bracket = 0
    paren = 0
    angle = 0

    while i < n:
        ch = src[i]
        if ch in ("'", '"', "`"):
            quote = ch
            i += 1
            while i < n and src[i] != quote:
                if src[i] == "\\":
                    i += 2
                else:
                    i += 1
            i += 1
            continue

        if src[i : i + 2] == "=>":
            i += 2
            continue

        if brace == 0 and bracket == 0 and paren == 0 and angle == 0:
            if ch in stop_chars:
                return i

        if ch == "{":
            brace += 1
        elif ch == "}":
            if brace > 0:
                brace -= 1
            elif bracket == 0 and paren == 0 and angle == 0 and "}" in stop_chars:
                return i
        elif ch == "[":
            bracket += 1
        elif ch == "]":
            if bracket > 0:
                bracket -= 1
        elif ch == "(":
            paren += 1
        elif ch == ")":
            if paren > 0:
                paren -= 1
            elif brace == 0 and bracket == 0 and angle == 0 and ")" in stop_chars:
                return i
        elif ch == "<":
            angle += 1
        elif ch == ">":
            if angle > 0:
                angle -= 1

        i += 1
    return i


def erase_colon_types_in_declarations(code: str) -> str:
    decl_re = re.compile(r"\b(const|let|var)\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*")
    pos = 0
    out: list[str] = []
    while True:
        m = decl_re.search(code, pos)
        if not m:
            out.append(code[pos:])
            break
        out.append(code[pos : m.start()])
        end_type = consume_balanced_type(code, m.end(), {"=", ";"})
        sep = " " if end_type < len(code) and code[end_type] == "=" else ""
        out.append(f"{m.group(1)} {m.group(2)}{sep}")
        pos = end_type
    code = "".join(out)

    prop_re = re.compile(r"^([ \t]{2})([A-Za-z_][A-Za-z0-9_]*)\s*:\s*", flags=re.MULTILINE)
    pos = 0
    out = []
    while True:
        m = prop_re.search(code, pos)
        if not m:
            out.append(code[pos:])
            break
        end_type = consume_balanced_type(code, m.end(), {"=", ";", ",", "\n"})
        if end_type < len(code) and code[end_type] in ("=", ";"):
            type_slice = code[m.end() : end_type].strip()
            is_valid_prop_type = True
            if code[end_type] == ";" and ("(" in type_slice and "=>" not in type_slice):
                is_valid_prop_type = False
            if is_valid_prop_type:
                out.append(code[pos : m.start()])
                out.append(f"{m.group(1)}{m.group(2)}")
                if code[end_type] == "=":
                    out.append(" ")
                pos = end_type
                continue
        out.append(code[pos : m.end()])
        pos = m.end()
    return "".join(out)


def erase_function_signatures(code: str) -> str:
    sig_re = re.compile(
        r"(\bfunction\s+[A-Za-z_][A-Za-z0-9_]*\s*\(|"
        r"^[ \t]{2}(?:async\s+)?[A-Za-z_][A-Za-z0-9_]*\s*\(|"
        r"\([ \t]*\)\s*:\s*[A-Za-z_\{]|"
        r"\([ \t]*[A-Za-z_][A-Za-z0-9_]*\??\s*:)",
        flags=re.MULTILINE,
    )

    KEYWORDS_NOT_METHODS = {"if", "for", "while", "switch", "catch", "return"}

    pos = 0
    out: list[str] = []
    n = len(code)

    while True:
        m = sig_re.search(code, pos)
        if not m:
            out.append(code[pos:])
            break

        token = m.group(0)
        first_word_m = re.match(r"^[ \t]*(?:async\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(", token)
        if first_word_m and first_word_m.group(1) in KEYWORDS_NOT_METHODS:
            out.append(code[pos : m.end()])
            pos = m.end()
            continue

        open_paren_idx = code.find("(", m.start())
        out.append(code[pos : open_paren_idx + 1])

        p = open_paren_idx + 1
        while p < n and code[p] != ")":
            while p < n and code[p] in " \t\r\n,":
                out.append(code[p])
                p += 1
            if p < n and code[p] == ")":
                break
            if code[p : p + 3] == "...":
                out.append("...")
                p += 3
            id_m = re.match(r"[A-Za-z_][A-Za-z0-9_]*", code[p:])
            if not id_m:
                break
            out.append(id_m.group(0))
            p += len(id_m.group(0))
            if p < n and code[p] == "?":
                p += 1
            while p < n and code[p] in " \t":
                p += 1
            if p < n and code[p] == ":":
                p += 1
                p = consume_balanced_type(code, p, {",", "=", ")"})
            if p < n and code[p] == "=":
                end_def = consume_balanced_type(code, p + 1, {",", ")"})
                out.append(" = " + code[p + 1 : end_def].strip())
                p = end_def
            elif p < n and code[p] not in (",", ")"):
                end_call = consume_balanced_type(code, p, {")"})
                out.append(code[p:end_call])
                p = end_call

        if p < n and code[p] == ")":
            out.append(")")
            p += 1

        ws_p = p
        while ws_p < n and code[ws_p] in " \t\r\n":
            ws_p += 1
        if ws_p < n and code[ws_p] == ":":
            end_ret = consume_return_type(code, ws_p + 1)
            if end_ret < n and (code[end_ret] == "{" or code[end_ret : end_ret + 2] == "=>"):
                out.append(" ")
                p = end_ret

        pos = p

    return "".join(out)


def strip_as_unknown_casts(seg: str) -> str:
    """Xóa sạch mọi biểu thức `as unknown as { ... }` kể cả kiểu object lồng nhiều tầng ngoặc."""
    out: list[str] = []
    pos = 0
    pat = re.compile(r"\s+as\s+unknown\s+as\s+\{")
    while True:
        m = pat.search(seg, pos)
        if not m:
            out.append(seg[pos:])
            break
        out.append(seg[pos : m.start()])
        i = m.end()
        depth = 1
        while i < len(seg) and depth > 0:
            if seg[i] == "{":
                depth += 1
            elif seg[i] == "}":
                depth -= 1
            i += 1
        pos = i
    return "".join(out)


def strip_typescript_types(ts_code: str, strip_imports_exports: bool = False) -> str:
    code = ts_code

    code = re.sub(r"declare\s+global\s*\{[\s\S]*?\n\}\n?", "", code)
    code = re.sub(
        r"^\s*import\s+type\s+\{[\s\S]*?\}\s*from\s*['\"][^'\"]+['\"];?\s*$",
        "",
        code,
        flags=re.MULTILINE,
    )

    lines = code.splitlines()
    out_lines: list[str] = []
    skip_interface_depth = 0
    in_type_alias = False
    type_brace_depth = 0

    for line in lines:
        stripped = line.strip()
        if skip_interface_depth > 0:
            skip_interface_depth += line.count("{") - line.count("}")
            if skip_interface_depth <= 0:
                skip_interface_depth = 0
            continue

        if in_type_alias:
            type_brace_depth += line.count("{") - line.count("}")
            if type_brace_depth <= 0 and stripped.endswith(";"):
                in_type_alias = False
                type_brace_depth = 0
            continue

        if re.match(r"^(export\s+)?interface\s+\w+", stripped):
            depth = line.count("{") - line.count("}")
            if depth > 0:
                skip_interface_depth = depth
            continue

        if re.match(r"^(export\s+)?type\s+\w+\s*=", stripped):
            type_brace_depth = line.count("{") - line.count("}")
            if not (type_brace_depth <= 0 and stripped.endswith(";")):
                in_type_alias = True
            else:
                type_brace_depth = 0
            continue

        out_lines.append(line)

    code = "\n".join(out_lines)

    if strip_imports_exports:
        code = re.sub(
            r"^\s*import\s+\{[\s\S]*?\}\s*from\s*['\"][^'\"]+['\"];?\s*$",
            "",
            code,
            flags=re.MULTILINE,
        )
        code = re.sub(
            r"^\s*export\s+(const|let|var|function|class)\b",
            r"\1",
            code,
            flags=re.MULTILINE,
        )
    else:
        code = re.sub(r"(from\s+['\"][^'\"]+)\.ts(['\"])", r"\1.mjs\2", code)

    code = re.sub(r"^(\s*)(public|private)\s+(async\s+)?", r"\1\3", code, flags=re.MULTILINE)
    code = re.sub(r"\b(Array|Map|Set|Promise)\s*<[^>;\n]+>(?=\s*\()", r"\1", code)
    code = re.sub(r"\bfunction\s+(\w+)\s*<[A-Za-z0-9_,\s]+>\s*\(", r"function \1(", code)

    code = erase_colon_types_in_declarations(code)
    code = erase_function_signatures(code)

    token_pattern = re.compile(
        r"('(?:\\.|[^'\\])*'|\"(?:\\.|[^\"\\])*\"|`(?:\\.|[^`\\])*`|//[^\n]*|/\*[\s\S]*?\*/)"
    )
    parts = token_pattern.split(code)
    for idx in range(0, len(parts), 2):
        seg = parts[idx]
        seg = re.sub(r"([A-Za-z0-9_\]\)])!(?![=])", r"\1", seg)
        seg = strip_as_unknown_casts(seg)
        seg = re.sub(
            r"\s+as\s+(?:readonly\s+)?[A-Za-z_][A-Za-z0-9_<>,\s\[\]\|'\"&]*(?=[;\),\n\]\}])",
            "",
            seg,
        )
        parts[idx] = seg

    return "".join(parts)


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
    COMPILED_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Biên dịch các module lõi thuần TypeScript sang .mjs để Node.js chạy kiểm thử 1.500 đơn hàng
    for rel in PURE_CORE_MODULES:
        ts_path = SRC_DIR / rel
        if not ts_path.exists():
            raise FileNotFoundError(f"Missing source module: {ts_path}")
        raw_ts = ts_path.read_text(encoding="utf-8")
        mjs_code = strip_typescript_types(raw_ts, strip_imports_exports=False)
        mjs_out = COMPILED_DIR / rel.replace(".ts", ".mjs")
        mjs_out.parent.mkdir(parents=True, exist_ok=True)
        mjs_out.write_text(mjs_code, encoding="utf-8")

    # 2. Nhúng trọn bộ bundle Three.js 3D & CSS production từ Vite vào PLAY_NOW_MVP.html chạy trực tiếp 1 chạm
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
    print(f"[OK] Built .compiled_esm/ pure core & 3D PLAY_NOW_MVP.html ({size_kb:.1f} KB, from {bundle_label})")


if __name__ == "__main__":
    main()

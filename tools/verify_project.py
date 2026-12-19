#!/usr/bin/env python3
"""
Trình kiểm định tự động toàn diện dự án Tiệm Ăn Đêm Hẻm Nhỏ (Anti IDE Verification Suite v1.3):
1. Kiểm tra cấu trúc tệp chuẩn Anti IDE (29 tệp) & tài liệu Master Prompts 5 Pha (14 Prompts từ 0.1 -> 5.2).
2. Kiểm tra khớp 1-1 bộ 55 tệp .webp (kích thước, kênh Alpha tách nền trên 53 sprite cắt lớp, tổng dung lượng < 3 MB) giữa AssetManifest.ts, ASSET_PIPELINE_55_WEBP_PROMPTS.md và public/assets/.
3. Kiểm tra quy chuẩn TypeScript nghiêm ngặt (0 `any`, 0 `@ts-ignore`, khớp ID DOM giữa HTML và TS).
4. Kiểm tra chuẩn cảm ứng Mobile (`min-height: 44px` trên mọi nhóm nút tương tác & bố cục 2 cột màn hình ngang `@media (max-height: 540px)`).
5. Kiểm tra cú pháp JavaScript và chạy giả lập DOM thực tế trên bản `PLAY_NOW_MVP.html` bằng Node.js `vm` (chế biến đủ 4 Trạm lên Khay Combo, tự mở nút khi nhiệt nướng >=25%, giao khay, Escape đóng Shop, Reset Save 2 chạm an toàn, khách hết kiên nhẫn và chuyển sang Đêm 2).
6. Thực thi bộ kiểm thử 1.500 đơn hàng `tools/headless_gameplay_audit.mjs`.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path
from PIL import Image

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

PROJECT_ROOT = Path(__file__).resolve().parent.parent

REQUIRED_FILES = [
    "README.md",
    "AGENTS.md",
    "MASTER_PROMPTS_5_PHA_ANTI_IDE.md",
    "ASSET_PIPELINE_55_WEBP_PROMPTS.md",
    "AUDIT_REPORT_3_ROUNDS.md",
    "PLAY_NOW_MVP.html",
    "index.html",
    "package.json",
    "tsconfig.json",
    "vite.config.ts",
    "capacitor.config.ts",
    "public/manifest.webmanifest",
    ".vscode/tasks.json",
    "src/types/game.ts",
    "src/data/AssetManifest.ts",
    "src/data/RecipesConfig.ts",
    "src/data/CustomersStoryConfig.ts",
    "src/data/DecorUpgradesConfig.ts",
    "src/state/GameCore.ts",
    "src/state/SaveManager.ts",
    "src/platform/PlatformBridge.ts",
    "src/audio/ProceduralAsmrAudio.ts",
    "src/stations/StationControllers.ts",
    "src/engine/DioramaStage.ts",
    "src/main.ts",
    "tools/generate_starter_webp_assets.py",
    "tools/build_standalone_mvp.py",
    "tools/headless_gameplay_audit.mjs",
    "tools/verify_project.py",
]

FULL_BLEED_OPAQUE_KEYS = {"bg_rainy_alley", "fg_wood_counter"}


def check_required_files() -> None:
    missing = [f for f in REQUIRED_FILES if not (PROJECT_ROOT / f).exists()]
    if missing:
        raise AssertionError(f"Missing required project files: {missing}")

    prompts_md = (PROJECT_ROOT / "MASTER_PROMPTS_5_PHA_ANTI_IDE.md").read_text(encoding="utf-8")
    expected_prompts = [
        "Prompt 0.1",
        "Prompt 0.2",
        "Prompt 1.1",
        "Prompt 1.2",
        "Prompt 2.1",
        "Prompt 2.2",
        "Prompt 2.3",
        "Prompt 2.4",
        "Prompt 3.1",
        "Prompt 3.2",
        "Prompt 4.1",
        "Prompt 4.2",
        "Prompt 5.1",
        "Prompt 5.2",
    ]
    for p in expected_prompts:
        if p not in prompts_md:
            raise AssertionError(f"MASTER_PROMPTS_5_PHA_ANTI_IDE.md missing section: {p}")
    print(f"[PASS] 1/6 Required files ({len(REQUIRED_FILES)} files) & 12+ Master Prompts verified.")


def check_55_webp_assets() -> None:
    manifest_ts = (PROJECT_ROOT / "src/data/AssetManifest.ts").read_text(encoding="utf-8")
    pipeline_md = (PROJECT_ROOT / "ASSET_PIPELINE_55_WEBP_PROMPTS.md").read_text(encoding="utf-8")

    pattern = re.compile(
        r"key:\s*'([^']+)'\s*,\s*relativePath:\s*'([^']+)'\s*,\s*category:\s*'([^']+)'\s*,\s*width:\s*(\d+)\s*,\s*height:\s*(\d+)"
    )
    entries = pattern.findall(manifest_ts)
    if len(entries) != 55:
        raise AssertionError(f"Expected 55 entries in AssetManifest.ts, got {len(entries)}")

    total_bytes = 0
    for key, rel_path, _cat, w_str, h_str in entries:
        short_subpath = rel_path.replace("assets/", "", 1)
        if short_subpath not in pipeline_md:
            raise AssertionError(f"Asset {short_subpath} ({key}) missing from ASSET_PIPELINE_55_WEBP_PROMPTS.md")

        disk_path = PROJECT_ROOT / "public" / rel_path
        if not disk_path.exists():
            raise AssertionError(f"Missing WebP file on disk: {disk_path}")

        total_bytes += disk_path.stat().st_size
        with Image.open(disk_path) as im:
            if im.format != "WEBP":
                raise AssertionError(f"File {disk_path} is {im.format}, expected WEBP")
            if im.size != (int(w_str), int(h_str)):
                raise AssertionError(f"Dimension mismatch for {rel_path}: got {im.size}, expected {(int(w_str), int(h_str))}")
            if key in FULL_BLEED_OPAQUE_KEYS:
                if im.mode not in ("RGB", "RGBA"):
                    raise AssertionError(f"Unexpected color mode for {rel_path}: {im.mode}")
            else:
                if im.mode != "RGBA":
                    raise AssertionError(f"Cutout sprite {rel_path} must be RGBA with transparency, got {im.mode}")
                if key != "mid_wooden_stall" and im.getpixel((0, 0))[3] != 0:
                    raise AssertionError(f"Cutout sprite {rel_path} corner pixel is not transparent!")
                alpha_hist = im.getchannel("A").histogram()
                opaque_ratio = sum(alpha_hist[128:]) / max(1, im.width * im.height)
                if opaque_ratio < 0.015:
                    raise AssertionError(
                        f"Cutout sprite {rel_path} is visually too sparse ({opaque_ratio:.4f} < 0.015)!"
                    )

    stage_ts = (PROJECT_ROOT / "src/engine/DioramaStage.ts").read_text(encoding="utf-8")
    cust_ts = (PROJECT_ROOT / "src/data/CustomersStoryConfig.ts").read_text(encoding="utf-8")
    for key, _rel_path, _cat, _w_str, _h_str in entries:
        direct = f"'{key}'" in stage_ts or f"'{key}'" in cust_ts
        dynamic = (
            (key.startswith("broth_") and "`broth_${" in stage_ts)
            or (key.startswith("noodle_base_") and "`noodle_base_${" in stage_ts)
            or (key.startswith("glaze_") and "`glaze_${" in stage_ts)
            or (key.startswith("fry_") and "`fry_${" in stage_ts)
            or (key.startswith("coat_") and "`coat_${" in stage_ts)
            or (key.startswith("liquid_") and "`liquid_${" in stage_ts)
        )
        if not (direct or dynamic):
            raise AssertionError(f"Manifest asset '{key}' is never wired in DioramaStage.ts!")

    total_mb = total_bytes / (1024 * 1024)
    if total_mb > 3.0:
        raise AssertionError(f"Web-First asset budget exceeded 3.0 MB: {total_mb:.2f} MB")
    print(f"[PASS] 2/6 All 55 .webp assets verified 1-to-1 & wired 55/55 (53 RGBA cutouts + 2 full-bleed layers, {total_mb:.2f} MB < 3.0 MB).")


def check_typescript_strict_and_dom_ids() -> None:
    tsconfig = json.loads((PROJECT_ROOT / "tsconfig.json").read_text(encoding="utf-8"))
    if not tsconfig.get("compilerOptions", {}).get("strict"):
        raise AssertionError("tsconfig.json must have strict: true")

    html_text = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
    html_ids = set(re.findall(r'id="([^"]+)"', html_text))

    referenced_ids: set[str] = set()
    for ts_file in (PROJECT_ROOT / "src").rglob("*.ts"):
        text = ts_file.read_text(encoding="utf-8")
        if re.search(r":\s*any\b", text) or "@ts-ignore" in text:
            raise AssertionError(f"Forbidden `any` or `@ts-ignore` found in {ts_file}")
        for m in re.finditer(r"getElementById\(['\"]([^'\"]+)['\"]\)", text):
            referenced_ids.add(m.group(1))

    missing_dom_ids = referenced_ids - html_ids
    if missing_dom_ids:
        raise AssertionError(f"TypeScript references DOM IDs missing in index.html: {missing_dom_ids}")
    print(f"[PASS] 3/6 Strict TypeScript hygiene & {len(referenced_ids)} DOM IDs cross-checked.")


def check_mobile_touch_css() -> None:
    html_text = (PROJECT_ROOT / "index.html").read_text(encoding="utf-8")
    if "@media (max-height: 540px) and (min-width: 560px)" not in html_text:
        raise AssertionError("Missing landscape mobile 2-column responsive layout media query!")

    required_touch_classes = [
        ".hud-btn",
        ".station-tab-btn",
        ".ing-btn",
        ".secondary-action-btn",
        ".primary-tray-btn",
        ".tray-dish-chip",
        ".serve-customer-btn",
        ".shop-buy-btn",
        ".order-item-pill",
    ]
    for cls in required_touch_classes:
        m = re.search(re.escape(cls) + r"\s*\{([^}]+)\}", html_text)
        if not m:
            raise AssertionError(f"Missing CSS rule for touch button class {cls}")
        block = m.group(1)
        mh = re.search(r"min-height:\s*(\d+)px", block)
        if not mh or int(mh.group(1)) < 44:
            raise AssertionError(f"Button class {cls} violates Mobile >=44px touch target rule!")
    print(f"[PASS] 4/6 Mobile touch ergonomics (>=44px) & Portrait/Landscape responsive split-view verified.")


def check_standalone_mvp_dom_simulation() -> None:
    mvp_html = (PROJECT_ROOT / "PLAY_NOW_MVP.html").read_text(encoding="utf-8")
    m = re.search(r"<script>\s*([\s\S]*?)\s*</script>", mvp_html)
    if not m:
        raise AssertionError("PLAY_NOW_MVP.html does not contain inline bundled <script>")

    sim_runner = r"""
const vm = require('node:vm');
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync(process.argv[1], 'utf8');
const scriptMatch = html.match(/<script>\s*([\s\S]*?)\s*<\/script>/);
const jsCode = scriptMatch[1];

new vm.Script(jsCode, { filename: 'PLAY_NOW_MVP.inline.js' });

const elementsById = new Map();
let viewportW = 360;
let viewportH = 800;

function makeClassList() {
  const set = new Set();
  return {
    add: (...c) => c.forEach(x => set.add(x)),
    remove: (...c) => c.forEach(x => set.delete(x)),
    contains: (x) => set.has(x)
  };
}

function createMockElement(tag, id = '') {
  const listeners = new Map();
  const attrs = new Map();
  const children = [];
  const el = {
    tagName: tag.toUpperCase(),
    id,
    className: '',
    textContent: '',
    value: '',
    _innerHTML: '',
    disabled: false,
    title: '',
    style: { width: '', backgroundColor: '', display: '' },
    classList: makeClassList(),
    children,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    closest() { return null; },
    querySelector() { return null; },
    scrollTop: 0,
    select() {},
    focus() {},
    appendChild(child) { children.push(child); return child; },
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    click() {
      if (el.disabled) return;
      const arr = listeners.get('click') || [];
      arr.forEach(fn => fn({ preventDefault() {} }));
    },
    getBoundingClientRect() {
      return { width: viewportW, height: Math.floor(viewportH * 0.38) };
    },
    getContext(type) {
      if (type !== '2d') return null;
      return {
        save() {}, restore() {}, setTransform() {}, clearRect() {}, fillRect() {}, strokeRect() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
        quadraticCurveTo() {}, bezierCurveTo() {}, roundRect() {}, setLineDash() {},
        fill() {}, stroke() {}, clip() {}, translate() {}, rotate() {}, scale() {},
        fillText() {}, strokeText() {}, measureText(t) { return { width: String(t).length * 7 }; },
        drawImage() {},
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; }
      };
    }
  };
  Object.defineProperty(el, 'innerHTML', {
    get() { return el._innerHTML; },
    set(v) { el._innerHTML = v; if (v === '') children.length = 0; }
  });
  if (id) elementsById.set(id, el);
  return el;
}

const idRegex = /id="([^"]+)"/g;
let match;
while ((match = idRegex.exec(html)) !== null) {
  const id = match[1];
  const el = createMockElement(id === 'diorama-canvas' ? 'canvas' : 'div', id);
  if (id === 'shop-modal' || id === 'shift-summary-modal' || id === 'guide-modal') {
    el.classList.add('hidden');
  }
}

const rafQueue = [];
let nowMs = 1000;
const storage = new Map();
const winListeners = new Map();
const docListeners = new Map();

const sandboxWindow = {
  devicePixelRatio: 2,
  location: { protocol: 'file:' },
  localStorage: {
    getItem: (k) => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  },
  addEventListener(evt, fn) {
    if (!winListeners.has(evt)) winListeners.set(evt, []);
    winListeners.get(evt).push(fn);
  },
  setTimeout: (fn) => { fn(); return 1; },
  clearTimeout: () => {},
  setInterval: () => 1,
  requestAnimationFrame(cb) { rafQueue.push(cb); return rafQueue.length; }
};

const sandboxDocument = {
  hidden: false,
  getElementById: (id) => elementsById.get(id) || null,
  createElement: (tag) => createMockElement(tag),
  createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
  addEventListener(evt, fn) {
    if (!docListeners.has(evt)) docListeners.set(evt, []);
    docListeners.get(evt).push(fn);
  }
};

const ctx = vm.createContext({
  window: sandboxWindow,
  document: sandboxDocument,
  navigator: { vibrate: () => true },
  performance: { now: () => nowMs },
  requestAnimationFrame: (cb) => sandboxWindow.requestAnimationFrame(cb),
  setTimeout: sandboxWindow.setTimeout,
  clearTimeout: sandboxWindow.clearTimeout,
  setInterval: sandboxWindow.setInterval,
  Image: function() {},
  btoa, atob, TextEncoder, TextDecoder, Uint8Array,
  Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, Error, RegExp, console
});

vm.runInContext(jsCode, ctx);

(winListeners.get('DOMContentLoaded') || []).forEach(fn => fn());
assert.ok(rafQueue.length > 0, 'Game loop requestAnimationFrame phải được đăng ký');

function stepFrames(count, dtMs = 100) {
  for (let i = 0; i < count; i++) {
    nowMs += dtMs;
    const cb = rafQueue.shift();
    cb(nowMs);
  }
}

elementsById.get('btn-sandbox-toggle').click();
const tabButtons = elementsById.get('station-tabs-bar').children;
assert.equal(tabButtons.length, 4, 'Phải render đủ 4 nút chuyển Trạm');

// Trạm 1: Mì
tabButtons[0].click();
elementsById.get('station-controls-panel').children[0].children[1].children[0].click();
elementsById.get('station-controls-panel').children[1].children[1].children[0].click();
elementsById.get('station-controls-panel').children[2].children[1].children[0].click();
elementsById.get('station-controls-panel').children[3].children[1].click();

// Trạm 2: Nướng
tabButtons[1].click();
elementsById.get('station-controls-panel').children[0].children[1].children[0].click();
elementsById.get('station-controls-panel').children[2].children[1].children[0].click();
stepFrames(20, 100);
elementsById.get('station-controls-panel').children[3].children[1].click();

// Trạm 3: Chiên
tabButtons[2].click();
elementsById.get('station-controls-panel').children[0].children[1].children[0].click();
elementsById.get('station-controls-panel').children[1].children[1].children[0].click();
stepFrames(32, 100);
elementsById.get('station-controls-panel').children[1].children[1].children[0].click();
elementsById.get('station-controls-panel').children[2].children[1].children[0].click();
elementsById.get('station-controls-panel').children[3].children[1].click();

// Trạm 4: Nước mát
tabButtons[3].click();
elementsById.get('station-controls-panel').children[0].children[1].children[0].click();
elementsById.get('station-controls-panel').children[1].children[1].children[0].click();
elementsById.get('station-controls-panel').children[1].children[1].children[1].click();
elementsById.get('station-controls-panel').children[3].children[1].click();

assert.equal(elementsById.get('combo-tray-slots').children.length, 4, 'Cả 4 món từ 4 Trạm đều phải nằm trên Khay Combo!');

elementsById.get('btn-serve-order').click();
assert.equal(
  elementsById.get('combo-tray-slots').children[0].className,
  'tray-empty-hint',
  'Giao xong khay phải trở về trạng thái trống (tray-empty-hint)'
);

// Kiểm tra mở Shop & đóng bằng phím Escape
elementsById.get('btn-open-shop').click();
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), false);
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'Escape' }));
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), true, 'Phím Escape phải đóng được Cửa hàng');

// Kiểm tra xoay ngang điện thoại 844x390 & khép Ca Đêm 1 -> Đêm 2
viewportW = 844;
viewportH = 390;
// Đặt 1 món đang nướng dở trước khi sang Đêm 2 để kiểm tra dọn bếp sạch
tabButtons[1].click();
elementsById.get('station-controls-panel').children[0].children[1].children[0].click();
stepFrames(10, 100);
// Kiểm tra đổi sang cốt nướng thứ 2 phải reset nhiệt về 0 (không thừa hưởng nhiệt cũ)
elementsById.get('station-controls-panel').children[0].children[1].children[1].click();
assert.ok(
  elementsById.get('station-controls-panel').children[3].children[1].className.includes('disabled'),
  'Đổi sang loại xiên nướng mới phải reset nhiệt và khóa lại nút Đặt Lên Khay cho đến khi đủ nhiệt'
);

// Kiểm tra phím tắt H mở/đóng Hướng Dẫn & tránh chồng 2 modal
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'h' }));
assert.equal(elementsById.get('guide-modal').classList.contains('hidden'), false, 'Phím H phải mở Hướng Dẫn');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 's' }));
assert.equal(elementsById.get('guide-modal').classList.contains('hidden'), true, 'Mở Cửa hàng phải tự đóng Hướng Dẫn chống chồng modal');
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), false, 'Phím S phải mở Cửa hàng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 's' }));
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), true, 'Phím S lần 2 phải đóng Cửa hàng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'm' }));
assert.ok(elementsById.get('btn-audio-toggle').textContent.includes('Tắt'), 'Phím M phải tắt ASMR');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'm' }));
assert.ok(elementsById.get('btn-audio-toggle').textContent.includes('Bật'), 'Phím M lần 2 phải bật lại ASMR');

let guardSteps = 0;
while (elementsById.get('shift-summary-modal').classList.contains('hidden') && guardSteps < 6000) {
  stepFrames(1, 100);
  guardSteps++;
}
assert.equal(elementsById.get('shift-summary-modal').classList.contains('hidden'), false, 'Hết 6 lượt khách phải tự mở bảng Tổng Kết Ca Đêm');
assert.equal(elementsById.get('shift-stats-grid').children.length, 4, 'Bảng Tổng Kết Ca Đêm phải hiển thị đủ 4 thẻ thống kê');
elementsById.get('btn-next-night').click();
assert.ok(elementsById.get('hud-night-clock').textContent.includes('Đêm 2'), 'Bấm qua đêm mới phải chuyển sang Đêm 2');
assert.equal(
  elementsById.get('combo-tray-slots').children[0].className,
  'tray-empty-hint',
  'Sang Đêm 2 phải dọn sạch khay cũ'
);

// Kiểm tra nút Đặt Lại Tiến Trình 2 chạm an toàn + Xuất/Nhập Mã Lưu MAB1 & Chuyển đồ họa
elementsById.get('btn-open-shop').click();
assert.equal(elementsById.get('night-quests-bar').children.length, 2, 'Thanh nhiệm vụ ca đêm phải hiển thị đủ 2 nhiệm vụ');
assert.equal(elementsById.get('achievements-list').children.length, 6, 'Bảng Thành Tựu phải hiển thị đủ 6 huy hiệu');
elementsById.get('btn-toggle-graphics').click();
assert.ok(elementsById.get('btn-toggle-graphics').textContent.includes('Canvas'), 'Nút đồ họa phải chuyển sang Canvas');
elementsById.get('btn-export-save').click();
const exportedMab = elementsById.get('input-save-code').value;
assert.ok(exportedMab.startsWith('MAB1:'), 'Xuất mã lưu trong Cửa hàng phải tạo chuỗi MAB1:');

elementsById.get('btn-reset-save').click();
assert.ok(elementsById.get('hud-night-clock').textContent.includes('Đêm 2'), 'Chạm lần 1 chưa được xóa tiến trình ngay');
elementsById.get('btn-reset-save').click();
assert.ok(elementsById.get('hud-night-clock').textContent.includes('Đêm 1'), 'Chạm xác nhận lần 2 phải đưa quán về Đêm 1');

// Nhập lại mã lưu đã xuất ở Đêm 2 để xác nhận khôi phục đúng về Đêm 2
elementsById.get('btn-open-shop').click();
elementsById.get('input-save-code').value = exportedMab;
elementsById.get('btn-import-save').click();
assert.ok(elementsById.get('hud-night-clock').textContent.includes('Đêm 2'), 'Nhập lại mã lưu MAB1 phải khôi phục đúng Đêm 2');
"""
    res = subprocess.run(
        ["node", "-e", sim_runner, str(PROJECT_ROOT / "PLAY_NOW_MVP.html")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"PLAY_NOW_MVP.html DOM simulation failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print("[PASS] 5/6 PLAY_NOW_MVP.html 4-Station Combo, Landscape 844x390, Safe 2-Tap Reset & Night 1->2 rollover verified.")


def run_node_headless_gameplay_audit() -> None:
    res = subprocess.run(
        ["node", str(PROJECT_ROOT / "tools/headless_gameplay_audit.mjs")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"Headless gameplay audit failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print(f"[PASS] 6/6 {res.stdout.strip()}")


def main() -> None:
    print("=== TIỆM ĂN ĐÊM HẺM NHỎ — ANTI IDE FULL PROJECT VERIFICATION ===")
    check_required_files()
    check_55_webp_assets()
    check_typescript_strict_and_dom_ids()
    check_mobile_touch_css()
    check_standalone_mvp_dom_simulation()
    run_node_headless_gameplay_audit()
    print("=== ALL CHECKS PASSED (100%) ===")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)

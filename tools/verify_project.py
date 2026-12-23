#!/usr/bin/env python3
"""
Trình kiểm định tự động toàn diện dự án Tiệm Ăn Đêm Hẻm Nhỏ 3D (Anti IDE Verification Suite v3.1):
1. Kiểm tra cấu trúc tệp chuẩn Anti IDE (50 tệp, bao gồm Engine 3D Three.js) & tài liệu Master Prompts 5 Pha.
2. Kiểm tra khớp 1-1 bộ 55 tệp .webp (< 3 MB) & xác minh toàn bộ 9 vật phẩm Decor 3D được nối vào KitchenAndProps3D.ts.
3. Kiểm tra quy chuẩn TypeScript nghiêm ngặt (strict: true, 0 `any`, 0 `@ts-ignore`, khớp 100% DOM ID giữa HTML và TS).
4. Kiểm tra chuẩn cảm ứng Mobile (`min-height: >=44px`), chế độ xoay ngang & CSS tối ưu máy yếu `.low-end-mode`.
5. Kiểm tra cú pháp và chạy giả lập DOM thực tế trên bản `PLAY_NOW_MVP.html` 3D bằng Node.js `vm`
   (WebGL fallback an toàn, 3 Preset Máy Yếu / Cân Bằng / Đẹp, 6 nút tinh chỉnh & Zen Mode, phím tắt B/H/M/Esc không xung đột WASD,
   4 Trạm nhanh, 6 Thành Tựu, Xuất/Nhập mã lưu MAB1 và Reset 2 chạm).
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
    "public/assets/icons/icon-192.png",
    "public/assets/icons/icon-512.png",
    ".vscode/tasks.json",
    "src/types/game.ts",
    "src/data/AssetManifest.ts",
    "src/data/RecipesConfig.ts",
    "src/data/CustomersStoryConfig.ts",
    "src/data/DecorUpgradesConfig.ts",
    "src/data/NightEventsConfig.ts",
    "src/data/I18n.ts",
    "src/data/Regulars.ts",
    "src/state/GameCore.ts",
    "src/state/KitchenRecipes.ts",
    "src/state/SaveManager.ts",
    "src/platform/PlatformBridge.ts",
    "src/audio/ProceduralAsmrAudio.ts",
    "src/stations/RecipePicker.ts",
    "src/styles/app.css",
    "src/ui/ShopAndModalsUI.ts",
    "src/engine3d/ProceduralPBR.ts",
    "src/engine3d/AlleyWorld3D.ts",
    "src/engine3d/KitchenAndProps3D.ts",
    "src/engine3d/Characters3D.ts",
    "src/engine3d/Bistro3DTypes.ts",
    "src/engine3d/Bistro3DConstants.ts",
    "src/engine3d/StationSystem3D.ts",
    "src/engine3d/CustomerSystem3D.ts",
    "src/engine3d/InputCamera3D.ts",
    "src/engine3d/FirstPersonRig3D.ts",
    "src/engine3d/WorldOverlay3D.ts",
    "src/engine3d/EnvironmentFx3D.ts",
    "src/engine3d/Bistro3DGame.ts",
    "src/main.ts",
    "tools/generate_starter_webp_assets.py",
    "tools/build_standalone_mvp.py",
    "tools/headless_gameplay_audit.mjs",
    "tools/recipe_service_audit.mjs",
    "tools/engine3d_unit_audit.mjs",
    "tools/story_audit.mjs",
    "src/data/Conversations.ts",
    "src/data/Diary.ts",
    "src/data/DishNames.ts",
    "src/ui/Shutter.ts",
    "src/ui/TalkPanel.ts",
    "src/engine3d/Keepsakes3D.ts",
    "src/styles/fonts/fonts.css",
    "tools/verify_project.py",
]

FULL_BLEED_OPAQUE_KEYS = {"bg_rainy_alley", "fg_wood_counter"}


def check_required_files() -> None:
    missing = [f for f in REQUIRED_FILES if not (PROJECT_ROOT / f).exists()]
    if missing:
        raise AssertionError(f"Missing required project files: {missing}")

    prompts_md = (PROJECT_ROOT / "MASTER_PROMPTS_5_PHA_ANTI_IDE.md").read_text(encoding="utf-8")
    expected_prompts = [
        "Prompt 0.1", "Prompt 0.2", "Prompt 1.1", "Prompt 1.2",
        "Prompt 2.1", "Prompt 2.2", "Prompt 2.3", "Prompt 2.4",
        "Prompt 3.1", "Prompt 3.2", "Prompt 4.1", "Prompt 4.2",
        "Prompt 5.1", "Prompt 5.2",
    ]
    for p in expected_prompts:
        if p not in prompts_md:
            raise AssertionError(f"MASTER_PROMPTS_5_PHA_ANTI_IDE.md missing section: {p}")
    print(f"[PASS] 1/9 Required files ({len(REQUIRED_FILES)} files, 3D Engine included) & Master Prompts verified.")


def check_55_webp_assets_and_3d_decor() -> None:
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
                    raise AssertionError(f"Cutout sprite {rel_path} is visually too sparse ({opaque_ratio:.4f})!")

    # Kiểm tra toàn bộ 9 vật phẩm Decor trong DecorUpgradesConfig.ts đều có mô hình 3D thật trong KitchenAndProps3D.ts
    decor_cfg_ts = (PROJECT_ROOT / "src/data/DecorUpgradesConfig.ts").read_text(encoding="utf-8")
    models_3d_ts = (PROJECT_ROOT / "src/engine3d/KitchenAndProps3D.ts").read_text(encoding="utf-8")
    upgrade_ids = re.findall(r"id:\s*'([^']+)'", decor_cfg_ts)
    if len(upgrade_ids) != 9:
        raise AssertionError(f"Expected 9 upgrades in DecorUpgradesConfig.ts, got {len(upgrade_ids)}")
    for uid in upgrade_ids:
        if f"'{uid}'" not in models_3d_ts:
            raise AssertionError(f"3D Decor model missing in KitchenAndProps3D.ts for upgrade '{uid}'")

    total_mb = total_bytes / (1024 * 1024)
    if total_mb > 3.0:
        raise AssertionError(f"Web-First asset budget exceeded 3.0 MB: {total_mb:.2f} MB")
    print(f"[PASS] 2/9 All 55 .webp assets ({total_mb:.2f} MB < 3.0 MB) & all 9/9 3D Decor models verified.")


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
        for m in re.finditer(r"setActive\(['\"]([^'\"]+)['\"]", text):
            referenced_ids.add(m.group(1))

    missing_dom_ids = referenced_ids - html_ids
    if missing_dom_ids:
        raise AssertionError(f"TypeScript references DOM IDs missing in index.html: {missing_dom_ids}")
    print(f"[PASS] 3/9 Strict TypeScript hygiene (0 `any`) & {len(referenced_ids)} DOM IDs cross-checked.")


def check_mobile_touch_and_low_end_css() -> None:
    css_text = (PROJECT_ROOT / "src/styles/app.css").read_text(encoding="utf-8")
    mvp_html = (PROJECT_ROOT / "PLAY_NOW_MVP.html").read_text(encoding="utf-8")
    if "@media (max-height: 540px) and (min-width: 560px)" not in css_text:
        raise AssertionError("Missing landscape mobile responsive layout media query in src/styles/app.css!")
    if "#app-shell.low-end-mode" not in css_text or "backdrop-filter: none !important" not in css_text:
        raise AssertionError("Missing `.low-end-mode` GPU blur disable rules in src/styles/app.css!")
    if "<style>" not in mvp_html or "#app-shell.low-end-mode" not in mvp_html:
        raise AssertionError("PLAY_NOW_MVP.html is missing inlined CSS bundle!")

    required_touch_classes = [
        ".hud-btn",
        ".quick-station-btn",
        ".action-primary-btn",
        ".dash-action-btn",
        ".toss-dish-btn",
        ".preset-btn",
        ".shop-buy-btn",
        ".secondary-action-btn",
        ".serve-customer-btn",
    ]
    for cls in required_touch_classes:
        m = re.search(r"(?:^|\n)[ \t]*" + re.escape(cls) + r"\s*\{([^}]+)\}", css_text)
        if not m:
            raise AssertionError(f"Missing CSS rule for touch button class {cls}")
        block = m.group(1)
        mh = re.search(r"min-height:\s*(\d+)px", block)
        if not mh or int(mh.group(1)) < 44:
            raise AssertionError(f"Button class {cls} violates Mobile >=44px touch target rule!")
    print("[PASS] 4/9 Mobile touch ergonomics (>=44px), Landscape HUD, Low-End CSS & inlined MVP CSS verified.")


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

new vm.Script(jsCode, { filename: 'PLAY_NOW_MVP.3d.inline.js' });

const elementsById = new Map();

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
    clientWidth: 1280,
    clientHeight: 720,
    style: { width: '', height: '', display: '', transform: '', fontSize: '', color: '', marginTop: '', borderColor: '' },
    classList: makeClassList(),
    relList: { supports: () => false },
    children,
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    closest() { return null; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    scrollTop: 0,
    select() {},
    focus() {},
    setPointerCapture() {},
    appendChild(child) { children.push(child); return child; },
    remove() {},
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, []);
      listeners.get(evt).push(fn);
    },
    click() {
      if (el.disabled) return;
      const arr = listeners.get('click') || [];
      arr.forEach(fn => fn({ preventDefault() {}, stopPropagation() {} }));
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 112, height: 112 };
    },
    getContext() { return null; }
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
  const el = createMockElement('div', id);
  if (id === 'shop-modal' || id === 'shift-summary-modal' || id === 'guide-modal') {
    el.classList.add('hidden');
  }
}

const storage = new Map();
const winListeners = new Map();

const sandboxWindow = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
  location: { protocol: 'file:', hostname: '' },
  localStorage: {
    getItem: (k) => storage.has(k) ? storage.get(k) : null,
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k)
  },
  addEventListener(evt, fn) {
    if (!winListeners.has(evt)) winListeners.set(evt, []);
    winListeners.get(evt).push(fn);
  },
  setTimeout: () => 1,
  clearTimeout: () => {},
  setInterval: () => 1,
  requestAnimationFrame: () => 1
};

const sandboxDocument = {
  hidden: false,
  activeElement: null,
  documentElement: { lang: 'vi' },
  body: createMockElement('body'),
  getElementById: (id) => elementsById.get(id) || null,
  createElement: (tag) => createMockElement(tag),
  createElementNS: (_ns, tag) => createMockElement(tag),
  createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
  querySelectorAll: () => [],
  addEventListener() {}
};

const ctx = vm.createContext({
  window: sandboxWindow,
  self: sandboxWindow,
  globalThis: sandboxWindow,
  document: sandboxDocument,
  navigator: { userAgent: 'NodeMock', vibrate: () => true },
  performance: { now: () => 1000 },
  MutationObserver: function () { return { observe() {}, disconnect() {} }; },
  requestAnimationFrame: sandboxWindow.requestAnimationFrame,
  setTimeout: sandboxWindow.setTimeout,
  clearTimeout: sandboxWindow.clearTimeout,
  setInterval: sandboxWindow.setInterval,
  Image: function () {},
  URL,
  Blob: function () {},
  btoa, atob, TextEncoder, TextDecoder,
  Uint8Array, Float32Array, Int32Array, Uint16Array, Uint32Array, Int16Array, Int8Array, Float64Array, DataView, ArrayBuffer,
  Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, WeakSet, Symbol, JSON, Promise, Error, TypeError, RangeError, RegExp, console
});

vm.runInContext(jsCode, ctx);
(winListeners.get('DOMContentLoaded') || []).forEach(fn => fn());

// 1. Khi môi trường headless không có WebGL, game phải hiển thị fallback card êm ái (không crash)
assert.ok(elementsById.get('bistro-3d-viewport').children.length >= 1, 'Phải hiển thị thẻ WebGL fallback khi môi trường thiếu WebGL');
assert.equal(elementsById.get('night-quests-bar').children.length, 2, 'Phải hiển thị 2 nhiệm vụ ca đêm');
assert.equal(elementsById.get('quick-station-bar').children.length, 4, 'Phải hiển thị đủ 4 nút chạy nhanh tới Trạm');
assert.ok(elementsById.get('btn-action-primary'), 'Phải có nút Hành Động Chính (Space)');
assert.ok(elementsById.get('btn-dash'), 'Phải có nút Lướt Nhanh (Shift)');
assert.ok(elementsById.get('counter-prep-bar'), 'Phải có bảng chế biến Counter POV');
assert.ok(elementsById.get('btn-counter-exit'), 'Phải có nút Thoát quầy bếp');

// 1B. Cửa cuốn: mới vào thì đóng, chưa kéo cửa thì phím chơi không ăn, Enter kéo cửa lên
const shutterEl = elementsById.get('shutter');
assert.equal(shutterEl.classList.contains('hidden'), false, 'Mới vào quán cửa cuốn phải đang đóng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'p', preventDefault() {} }));
assert.equal(sandboxDocument.body.classList.contains('photo-mode'), false, 'Cửa còn đóng thì phím chụp hình chưa có tác dụng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'Enter', code: 'Enter', preventDefault() {} }));
assert.equal(shutterEl.classList.contains('opening') || shutterEl.classList.contains('hidden'), true, 'Enter phải kéo cửa cuốn lên');

// 2. Kiểm tra mở Cửa hàng 3D & Cài đặt tối ưu máy yếu
elementsById.get('btn-open-shop').click();
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), false);
assert.equal(elementsById.get('shop-upgrades-list').children.length, 9, 'Phải hiển thị đủ 9 nâng cấp 3D');
assert.equal(elementsById.get('achievements-list').children.length, 6, 'Phải hiển thị đủ 6 Thành Tựu');

// 3. Kiểm tra 3 Preset Tối Ưu Máy Yếu & các nút tinh chỉnh + Zen Mode
elementsById.get('btn-preset-low').click();
assert.equal(elementsById.get('app-shell').classList.contains('low-end-mode'), true, 'Preset Máy Yếu phải bật .low-end-mode tắt blur GPU');
assert.equal(sandboxDocument.body.classList.contains('low-end-mode'), true, 'Preset Máy Yếu phải gắn .low-end-mode lên body để tắt blur cả Modal và Whisper');
assert.ok(elementsById.get('btn-toggle-fps').textContent.includes('30 FPS'));
assert.ok(elementsById.get('btn-toggle-dpr').textContent.includes('1x'));
assert.ok(elementsById.get('btn-toggle-shadows').textContent.includes('Tắt'));
assert.ok(elementsById.get('btn-toggle-weather').textContent.includes('Tắt'));

elementsById.get('btn-toggle-zen').click();
assert.ok(elementsById.get('btn-toggle-zen').textContent.includes('Bật'), 'Phải bật được Chế Độ Thư Giãn (Zen Mode)');
elementsById.get('btn-toggle-fps-hud').click();
assert.equal(elementsById.get('fps-hud-badge').style.display, 'inline-flex', 'Phải hiển thị bộ đo FPS khi bật');

elementsById.get('btn-preset-high').click();
assert.equal(elementsById.get('app-shell').classList.contains('low-end-mode'), false, 'Preset Đẹp phải tắt .low-end-mode');
assert.ok(elementsById.get('btn-toggle-fps').textContent.includes('60 FPS'));
assert.ok(elementsById.get('btn-toggle-dpr').textContent.includes('2x'));

// 4. Kiểm tra phím tắt B / H / Esc / M và ĐẢM BẢO phím S KHÔNG mở Shop (dành riêng cho WASD)
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'Escape' }));
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), true, 'Esc phải đóng Cửa hàng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 's' }));
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), true, 'Phím S phải dành cho WASD, KHÔNG được mở Cửa hàng!');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'h' }));
assert.equal(elementsById.get('guide-modal').classList.contains('hidden'), false, 'Phím H phải mở Hướng Dẫn');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'b' }));
assert.equal(elementsById.get('guide-modal').classList.contains('hidden'), true, 'Mở Shop bằng B phải tự đóng Guide');
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), false, 'Phím B phải mở Cửa hàng');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'Escape' }));
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'b', ctrlKey: true }));
assert.equal(elementsById.get('shop-modal').classList.contains('hidden'), true, 'Ctrl+B không được cướp tổ hợp phím trình duyệt');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'b' }));
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'm' }));
assert.ok(elementsById.get('btn-audio-toggle').textContent.includes('Tắt'), 'Phím M phải tắt ASMR');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'm' }));
assert.ok(elementsById.get('btn-audio-toggle').textContent.includes('Bật'), 'Phím M lần 2 phải bật lại ASMR');
elementsById.get('btn-toggle-cam-view').click();
assert.ok(elementsById.get('btn-toggle-cam-view').textContent.includes('Nhìn cả quán'), 'Đang nhìn cả quán mà bấm vào bếp thì nhãn phải đổi thành Nhìn cả quán');
elementsById.get('btn-reset-cam').click();
assert.ok(elementsById.get('btn-toggle-cam-view').textContent.includes('Đứng vào bếp'), 'Đặt lại góc nhìn phải về nhìn cả quán (nhãn Đứng vào bếp)');
assert.ok(elementsById.get('fps-crosshair'), 'Phải có tâm ngắm First-Person');
assert.ok(elementsById.get('fps-reticle-prompt'), 'Phải có nhãn gợi ý tâm ngắm');
assert.ok(elementsById.get('btn-lock-mouse'), 'Phải có nút Khóa Chuột FPS');
assert.ok(elementsById.get('order-tickets-rail'), 'Phải có dãy Kẹp Phiếu Order');
assert.ok(elementsById.get('talk-panel'), 'Phải có khung trò chuyện với khách');
elementsById.get('btn-photo-mode').click();
assert.equal(sandboxDocument.body.classList.contains('photo-mode'), true, 'Bấm Chụp Ảnh phải ẩn HUD bằng body.photo-mode');
(winListeners.get('keydown') || []).forEach(fn => fn({ key: 'Escape' }));
assert.equal(sandboxDocument.body.classList.contains('photo-mode'), false, 'Phím Escape phải thoát Photo Mode an toàn');

// 5. Kiểm tra Xuất mã lưu MAB1 -> Reset 2 chạm an toàn -> Nhập lại mã lưu khôi phục Zen + High Preset
elementsById.get('btn-export-save').click();
const exportedMab = elementsById.get('input-save-code').value;
assert.ok(exportedMab.startsWith('MAB1:'), 'Xuất mã lưu phải tạo chuỗi MAB1:');

elementsById.get('btn-reset-save').click();
assert.ok(elementsById.get('btn-toggle-zen').textContent.includes('Bật'), 'Chạm Reset lần 1 chưa được xóa lưu');
elementsById.get('btn-reset-save').click();
assert.ok(elementsById.get('btn-toggle-zen').textContent.includes('Tắt'), 'Chạm Reset lần 2 phải đưa cài đặt về mặc định');

elementsById.get('btn-open-shop').click();
elementsById.get('input-save-code').value = exportedMab;
elementsById.get('btn-import-save').click();
assert.ok(elementsById.get('btn-toggle-zen').textContent.includes('Bật'), 'Nhập lại MAB1 phải khôi phục đúng Zen Mode');

// 6. Kiểm tra bật chế độ Sandbox 4 Trạm & tính năng Pha 1-4 (Radio, Theme, i18n VI/EN, Onboarding, Catalog, Endless)
elementsById.get('btn-sandbox-toggle').click();
const unlockedBtns = elementsById.get('quick-station-bar').children.filter(b => !b.className.includes('locked'));
assert.equal(unlockedBtns.length, 4, 'Bật 4 Trạm phải mở khóa cả 4 nút chạy nhanh Trạm');

elementsById.get('btn-dismiss-onboarding').click();
assert.equal(elementsById.get('onboarding-guide-pill').classList.contains('hidden'), true, 'Bấm ẩn onboarding phải ẩn thanh gợi ý');

elementsById.get('btn-cycle-radio').click();
assert.ok(elementsById.get('btn-cycle-radio').textContent.includes('Phố cũ'), 'Đổi đài lần 1 phải sang Phố cũ');
elementsById.get('btn-cycle-theme').click();
assert.ok(elementsById.get('btn-cycle-theme').textContent.includes('Đỏ đêm rằm'), 'Đổi màu đèn lần 1 phải sang Đỏ đêm rằm');

elementsById.get('btn-toggle-lang').click();
assert.equal(sandboxDocument.documentElement.lang, 'en', 'Chuyển ngôn ngữ phải đặt documentElement.lang = en');
assert.ok(elementsById.get('btn-toggle-lang').textContent.includes('English'));
elementsById.get('btn-toggle-lang').click();
assert.equal(sandboxDocument.documentElement.lang, 'vi', 'Chuyển ngôn ngữ lần 2 phải quay lại vi');

elementsById.get('btn-open-shop').click();
assert.ok(elementsById.get('menu-catalog-list').children.length >= 4, 'Sổ Thực Đơn phải hiển thị đủ 4 nhóm trạm bếp');
assert.equal(elementsById.get('helper-upgrade-box').children.length, 1, 'Phải hiển thị thẻ nâng cấp Bé Phụ Bếp 3D');

elementsById.get('btn-toggle-endless').click();
assert.equal(elementsById.get('btn-end-endless').classList.contains('hidden'), false, 'Bật Endless Mode phải hiện nút Chốt ca vô tận');
elementsById.get('btn-end-endless').click();
assert.equal(elementsById.get('btn-end-endless').classList.contains('hidden'), true, 'Chốt ca vô tận phải ẩn nút và mở tổng kết');
elementsById.get('btn-next-night').click();
assert.ok(elementsById.get('hud-night-clock').textContent.includes('Đêm 1'), 'Chốt ca Endless 0 khách không được skip sang Đêm 2');
"""
    res = subprocess.run(
        ["node", "-e", sim_runner, str(PROJECT_ROOT / "PLAY_NOW_MVP.html")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"PLAY_NOW_MVP.html 3D DOM simulation failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print("[PASS] 5/9 3D PLAY_NOW_MVP.html Low-End Presets, Zen Mode, WASD/B/H/M Shortcuts, MAB1 & 2-Tap Reset verified.")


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
    print(f"[PASS] 6/9 {res.stdout.strip()}")


def run_node_recipe_service_audit() -> None:
    res = subprocess.run(
        ["node", str(PROJECT_ROOT / "tools/recipe_service_audit.mjs")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"Recipe service audit failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print(f"[PASS] 7/9 Recipe service audit: {res.stdout.strip()}")


def run_node_engine3d_unit_audit() -> None:
    res = subprocess.run(
        ["node", str(PROJECT_ROOT / "tools/engine3d_unit_audit.mjs")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"Engine3D/Audio/I18n unit audit failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print(f"[PASS] 8/9 {res.stdout.strip()}")


def run_node_story_audit() -> None:
    res = subprocess.run(
        ["node", str(PROJECT_ROOT / "tools/story_audit.mjs")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=False,
    )
    if res.returncode != 0:
        raise AssertionError(f"Story audit failed:\nSTDOUT: {res.stdout}\nSTDERR: {res.stderr}")
    print(f"[PASS] 9/9 {res.stdout.strip()}")


def main() -> None:
    print("=== TIỆM ĂN ĐÊM HẺM NHỎ 3D — ANTI IDE FULL PROJECT VERIFICATION ===")
    check_required_files()
    check_55_webp_assets_and_3d_decor()
    check_typescript_strict_and_dom_ids()
    check_mobile_touch_and_low_end_css()
    check_standalone_mvp_dom_simulation()
    run_node_headless_gameplay_audit()
    run_node_recipe_service_audit()
    run_node_engine3d_unit_audit()
    run_node_story_audit()
    print("=== ALL CHECKS PASSED (100%) ===")


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        print(f"[FAIL] {exc}", file=sys.stderr)
        sys.exit(1)

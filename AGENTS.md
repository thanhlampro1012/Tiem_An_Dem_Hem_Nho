# AGENTS.md — Quy Chuẩn Kiến Trúc & Lập Trình Cho Antigravity IDE (Anti IDE)

Tài liệu này định nghĩa bộ quy tắc bắt buộc cho AI Agent trong **Antigravity IDE (Anti IDE)** khi đọc, mở rộng hoặc chỉnh sửa dự án **Tiệm Ăn Đêm Hẻm Nhỏ 3D (`Midnight Alley Bistro 3D`) — 3D First-Person Web-First Cozy Restaurant Game**.

## 1. Triết Lý Kiến Trúc Cốt Lõi

1. **Web-First, App-Ready (1 Bộ Mã Nguồn — Đa Đích Phát Hành)**:
   - Chạy tức thì trên trình duyệt máy tính & điện thoại (30/60 FPS tùy preset, tài nguyên khởi đầu nhẹ dưới 3 MB).
   - Tương thích sẵn với các cổng Web Game (**Poki**, **CrazyGames**, **Itch.io**), **PWA** (`public/manifest.webmanifest`, `public/sw.js`), và đóng gói thẳng ra **iOS / Android App** qua **Capacitor** (`capacitor.config.ts`).
2. **Đồng Bộ Mã Nguồn 3 Lớp**:
   - `src/state/GameCore.ts`, `src/state/KitchenRecipes.ts`, `src/state/SaveManager.ts` & `src/data/*.ts`: Chứa toàn bộ toán học nấu ăn, tổ hợp công thức phân lớp (`Layered Recipe Schema`), chấm điểm đơn hàng đa món (Multiset Combo Matching), kinh tế học Cấp 1–15 và bảo vệ dữ liệu lưu trữ. Lớp này **thuần khiết (pure TypeScript/ESM)**, không phụ thuộc DOM để kiểm thử tự động bằng Node.js (`tools/headless_gameplay_audit.mjs` & `tools/recipe_service_audit.mjs`).
   - `src/engine3d/` (`Bistro3DGame.ts`, `Bistro3DConstants.ts`, `StationSystem3D.ts`, `CustomerSystem3D.ts`, `InputCamera3D.ts`, `AlleyWorld3D.ts`, `KitchenAndProps3D.ts`, `Characters3D.ts`, `EnvironmentFx3D.ts`, `FirstPersonRig3D.ts`, `Keepsakes3D.ts`, `ProceduralPBR.ts`, `WorldOverlay3D.ts`), `src/ui/` (`ShopAndModalsUI.ts`, `Shutter.ts`, `TalkPanel.ts`), `src/styles/app.css`, `src/audio/ProceduralAsmrAudio.ts` & `src/main.ts`: Lớp trình diễn 3D First-Person (kèm chế độ Toàn Cảnh 360° phím `V`), âm thanh ASMR Web Audio và giao diện HUD tối giản.
   - `PLAY_NOW_MVP.html`: Bản đóng gói độc lập chạy ngay 1 chạm khi mở trực tiếp bằng trình duyệt (không cần chạy server), tự nhúng cả JS và CSS bundle từ Vite qua `python3 tools/build_standalone_mvp.py`. **Mỗi khi sửa `src/` hoặc `index.html`, bắt buộc chạy lại `build_standalone_mvp.py` và `verify_project.py`.**

## 2. Quy Tắc Kỹ Thuật Bắt Buộc (`Strict Rules`)

- **TypeScript Nghiêm Ngặt (`strict: true`)**: Không dùng `any` hay `@ts-ignore`; mọi cấu trúc công thức, trạm chế biến, khách hàng và dữ liệu lưu đều phải khai báo rõ kiểu trong `src/types/game.ts`.
- **Chống Tràn Khung Thời Gian (`Delta-Time Clamping`)**: Trong mọi vòng lặp `requestAnimationFrame`, biến `dt` (giây) bắt buộc phải kẹp trần qua `clampDeltaTime` (`0 <= safeDt <= 0.1`) để khi chuyển tab hoặc điện thoại khựng nhịp, nhiệt độ Trạm 2 & Trạm 3 không nhảy vọt sang cháy khét hoặc sinh `NaN`.
- **Phục Hồi WebGL & Dọn Tài Nguyên (`Context Recovery & Disposal`)**: Phải lắng nghe `webglcontextlost` / `webglcontextrestored` trên canvas renderer (tạm dừng render và tái tạo `PMREM` env map khi khôi phục), và gọi `dispose()` qua sự kiện `pagehide` cho renderer, PBR, FX pools, `ProceduralAsmrAudio` và timers.
- **Tối Ưu Máy Yếu & Zero-GC FX Pools**: Hạt mưa (`InstancedMesh`), gợn nước, hơi khói và tia lửa dùng pool cố định trong `EnvironmentFx3D.ts`. Khi chạy preset `low`, bỏ qua `EffectComposer`/Bloom, giảm 50% độ phân giải texture `ProceduralPBR.ts`, bật `.low-end-mode` tắt `backdrop-filter`.
- **Bảo Đảm Mở Khóa Theo Đúng Cấp Độ Quán**:
  - **Trạm 1 (Mì / Phở / Ramen Nóng Hổi)**: Mở sẵn từ **Cấp 1**.
  - **Trạm 2 (Vỉ Nướng Than Hồng & Bánh Mì Áp Chảo)**: Mở từ **Cấp 4**.
  - **Trạm 3 (Chảo Chiên Giòn Ăn Kèm)**: Mở từ **Cấp 8**.
  - **Trạm 4 (Quầy Pha Nước Giải Khát)**: Mở từ **Cấp 12**.
  - Bộ sinh đơn hàng (`generateCustomerOrder`) **tuyệt đối chỉ sinh các món thuộc những trạm đã mở khóa** ở cấp độ hiện tại của người chơi (trừ khi bật *Thử 4 Trạm / Sandbox*).
- **So Khớp Khay Combo Theo Tập Hợp Đa Phần Tử (`Multiset Matching`)**: Khi khách gọi nhiều món trùng loại trong một khay Combo, thuật toán chấm điểm đánh dấu từng phần tử đã khớp (`usedIndices`), tuyệt đối không cho 1 món khớp đồng thời 2 yêu cầu.
- **Chuẩn Cảm Ứng Mobile (`Touch-First UX`)**:
  - Mọi nút tương tác chính đạt `min-height: >= 44px` trên cả màn hình dọc `360px` và xoay ngang thấp (`@media (max-height: 540px) and (min-width: 560px)`).
  - Sử dụng `Pointer Events` thống nhất, luôn xử lý `pointercancel` để không bị kẹt trạng thái kéo/di chuyển.
- **An Toàn Lưu Trữ (`Save Sanitization`)**: Mọi trường đọc từ `localStorage` qua `SaveManager` phải lọc `Number.isFinite()`, kẹp biên hợp lệ, kiểm tra `checksum` FNV-1a (hỗ trợ bản backup & mã `MAB1:`) và tự phục hồi mặc định nếu hỏng.

## 3. Quy Chuẩn Đồ Họa 3D & Tài Nguyên `.webp`

1. **Đồ Họa 3D Procedural PBR (`src/engine3d/ProceduralPBR.ts`)**: Toàn bộ cảnh quán ăn, hẻm mưa đêm, nhân vật và món ăn 3D dùng vật liệu `MeshStandardMaterial` thủ tục (`map + bumpMap + roughnessMap`) kèm bản đồ phản xạ môi trường IBL (`PMREMGenerator`) và Selective HDR Bloom.
2. **Bộ 55 Ảnh `.webp` (`public/assets/`, `< 3.0 MB`)**: Quản lý tập trung qua `src/data/AssetManifest.ts` (`ASSET_MANIFEST` + `INGREDIENT_ASSET_KEYS`), hiển thị trọn vẹn trong **Cửa Hàng 3D** (9 Decor), **Sổ Ký Ức Khách Quen** (8 chân dung), **Recipe Picker** & **Sổ Thực Đơn 4 Trạm** (35 nguyên liệu), có fallback tự ẩn êm ái khi chạy offline `file://`.
3. **Tính Năng Pha 1–4**: Chunk-split Three.js (`vite.config.ts` với `VITE_STANDALONE=1` riêng cho `PLAY_NOW_MVP.html`), Onboarding 3 bước Đêm 1, 4 Sự Kiện Đêm + Món Tủ `+30% Xu` (`src/data/NightEventsConfig.ts`), nâng cấp Bé Phụ Bếp 3D (`Lv.0–3`), Chế độ Thâu Đêm Vô Tận (`Endless Mode`), mốc 10 riêng cho cả 8 khách quen (`src/data/Regulars.ts`), 3 kênh Radio Lo-Fi & Guitar Serenade, 3 chủ đề ánh sáng 3D, và song ngữ VI/EN (`src/data/I18n.ts`).

4. **Lời văn và giao diện**: Mỗi khách quen có 4 lần kể trong `src/data/Conversations.ts`, viết đủ VI và EN. Viết như người trong hẻm nói chuyện: câu ngắn, không hoa mỹ, không dấu gạch ngang dài, không dấu chấm giữa. Tên món và tiền chỉ lấy từ `src/data/DishNames.ts`. Giao diện dùng vật liệu thật (cửa cuốn, phiếu giấy, giấy ô ly), không dùng kính mờ. Chữ trên biển 3D vẽ qua `createPaintedTexture`.

## 4. Quy Trình Kiểm Định Bắt Buộc Sau Mỗi Chỉnh Sửa

Sau khi hoàn thành bất kỳ chỉnh sửa nào trong Anti IDE, AI Agent phải chạy:

```bash
npx tsc --noEmit
npx vite build
python3 tools/build_standalone_mvp.py
python3 tools/verify_project.py
```

`verify_project.py` kiểm tra toàn bộ cấu trúc tệp, 55 `.webp` + 2 icon PNG PWA, 9/9 Decor 3D, TypeScript strict (`0 any`), DOM ID khớp, CSS Mobile/Low-End, mô phỏng DOM trên `PLAY_NOW_MVP.html`, **1.500 đơn hàng** (`tools/headless_gameplay_audit.mjs`) **600 đơn hàng** (`tools/recipe_service_audit.mjs`) và phần chuyện, nhật ký, kỷ vật (`tools/story_audit.mjs`). Chỉ khi báo **`ALL CHECKS PASSED (100%)`**, bản cập nhật mới hoàn tất.

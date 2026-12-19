# TIỆM ĂN ĐÊM HẺM NHỎ 3D (`Midnight Alley Bistro 3D`) — WebGL PBR Cozy Restaurant Game (`v1.4`)

Game bán quán ăn đêm **3D góc nhìn thứ nhất nhập vai (kèm góc nhìn Toàn Cảnh 360° phím `V`)** dựng trên **Three.js PBR + Selective HDR Bloom**. Người chơi đứng sau quầy gỗ giữa con hẻm mưa đêm sống động, tự tay chế biến đa nhiệm trên 4 trạm bếp, kẹp phiếu order, bưng khay phục vụ 6 bàn ăn (2 bàn quầy bar + 4 bàn ăn), gom xu vàng và lau bàn. Kiến trúc **Web-First → App-Ready** (1 bộ mã nguồn chạy trên Web, GitHub Pages, Poki/CrazyGames, PWA Offline và Capacitor iOS/Android).

## Điểm Nổi Bật Bản 3D (`v1.4`)

- **Kiến Trúc Đồ Họa PBR Thủ Tục & Ánh Sáng Điện Ảnh (`src/engine3d/`)**:
  - **Vật liệu PBR 3 lớp (`map + bumpMap + roughnessMap`)**: sàn gỗ sồi hun khói, đường hẻm nhựa ẩm có vũng nước phản chiếu ánh đèn neon, tường bếp gạch men trắng ngà ám khói, mái tôn lượn sóng, chụp hút khói inox xước. Tự giảm 50% độ phân giải texture ở preset `Máy Yếu` để mở game nhanh hơn.
  - **Bản đồ phản xạ IBL (`PMREMGenerator`), Selective HDR Bloom & WebGL Recovery**: đèn neon dọc, dây đèn Edison, than hồng, nến bàn và đèn lồng lụa phát hào quang ấm dịu; hỗ trợ tự tạm dừng và khôi phục khi trình duyệt mất WebGL context trên Mobile (`webglcontextlost`/`webglcontextrestored`).
  - **Con hẻm đêm sống động**: người đi đường cầm ô, ánh đèn pha xe quét qua đường ướt, gợn sóng giọt mưa, hơi khói mềm từ nồi phở/bếp than (Zero-GC pools).
- **Nhân Vật 3D, 4 Trạm Đa Nhiệm & Bộ 55 Ảnh `.webp`**:
  - **Góc nhìn Nhập Vai (`First-Person Eye-Level`) mặc định** kèm tâm ngắm tương tác, dụng cụ nấu 3D, dãy Kẹp Phiếu Order, khóa chuột FPS (`C`), chế độ chụp ảnh PNG (`P`) và **chuyển đổi Toàn Cảnh 360° (`V`)**.
  - **8 vị khách quen hẻm đêm & 9/9 nâng cấp Decor 3D**: hiển thị cả mô hình 3D thật trong quán lẫn **thumbnail `.webp` / chân dung khách** trong Cửa Hàng & Sổ Ký Ức (`src/ui/ShopAndModalsUI.ts`).
  - **Điều khiển tự nhiên**: `WASD` / Mũi tên, **Joystick cảm ứng Mobile**, phím `1–4` chạy tới Trạm, `Space`/`E`/chạm chuột để thao tác bếp, `Shift` lướt nhanh, `X` bỏ món.
- **Bộ Tối Ưu Cho Máy Yếu & Chế Độ Thư Giãn (`Tiệm & Cài đặt` / `B`)**:
  - **3 Preset 1 chạm**: `Đẹp (60 FPS · Bloom)` • `Cân Bằng (60 FPS · 1.5x)` • `Máy Yếu (30 FPS · tắt Bloom, bóng đổ, mưa, blur CSS .low-end-mode & PBR nhẹ)`.
  - **6 tùy chỉnh độc lập**: `30/60 FPS`, độ nét `2x/1.5x/1x/0.75x`, `Bóng đổ 3D`, `Mưa & Khói 3D`, `Hiện FPS thực tế`, `Chế độ Thư Giãn (Zen)`, **Âm thanh ASMR đa lớp (0 KB file ngoài)** và **Xuất/Nhập Mã Lưu `MAB1:`**.

## Cấu Trúc Mã Nguồn Chính

- `src/state/`, `src/data/`: Lõi toán học nấu ăn thuần khiết (`GameCore.ts`, `KitchenRecipes.ts`, `SaveManager.ts`), cấu hình thực đơn, khách quen, decor và `AssetManifest.ts`.
- `src/engine3d/`: Module 3D tách gọn (`Bistro3DGame.ts`, `Bistro3DConstants.ts`, `StationSystem3D.ts`, `CustomerSystem3D.ts`, `InputCamera3D.ts`, `AlleyWorld3D.ts`, `KitchenAndProps3D.ts`, `Characters3D.ts`, `EnvironmentFx3D.ts`, `FirstPersonRig3D.ts`, `ProceduralPBR.ts`, `WorldOverlay3D.ts`).
- `src/data/NightEventsConfig.ts`, `src/data/I18n.ts`, `src/data/Regulars.ts`: 4 sự kiện đêm & Món Tủ `+30%`, song ngữ **Tiếng Việt / English**, và kịch bản mốc 10 riêng cho cả **8 vị khách quen**.
- **Chiều sâu & cá nhân hóa**: **55/55 ảnh `.webp`** hiện diện trong UI (Cửa hàng, Sổ Ký Ức, Recipe Picker & Sổ Thực Đơn 4 Trạm), nâng cấp **Bé Phụ Bếp 3D (Lv.0–3)**, chế độ **Thâu Đêm Vô Tận (Endless Rush)**, **3 kênh Radio Lo-Fi**, **3 chủ đề ánh sáng 3D** và **tách chunk Three.js** (`vite.config.ts`) cho cache nhanh trên Web/PWA.
- `src/ui/ShopAndModalsUI.ts` & `src/styles/app.css`: UI Cửa Hàng, Sổ Ký Ức, Sổ Thực Đơn, Thành Tựu, Tổng Kết Ca Đêm & CSS responsive Mobile.
- `public/assets/`: 55 ảnh `.webp` + bộ icon PNG PWA (`192x192`, `512x512`).

## Chơi Ngay & Kiểm Định

- **Chơi 1 chạm không cần server**: Mở trực tiếp [PLAY_NOW_MVP.html](./PLAY_NOW_MVP.html) bằng Chrome, Edge hoặc Safari (nhúng sẵn cả JS & CSS).
- **Phiên bản Web trực tuyến (GitHub Pages)**: `https://thanhlampro1012.github.io/Tiem_An_Dem_Hem_Nho/`.
- **Phát triển & kiểm định cục bộ**:
  ```bash
  npm install
  npm run dev
  npx tsc --noEmit && npx vite build
  python3 tools/build_standalone_mvp.py && python3 tools/verify_project.py
  ```
- **Đóng gói App iOS / Android (Capacitor)**:
  ```bash
  npm run build && npx cap add android && npx cap add ios && npx cap sync
  ```

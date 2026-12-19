# TIỆM ĂN ĐÊM HẺM NHỎ (`Midnight Alley Bistro`) — 2.5D Web-First Cozy Restaurant Game (`v2.0 Verified`)

Game bán quán ăn đêm 2.5D không khí ấm cúng giữa hẻm mưa, thiết kế theo kiến trúc **Web-First → App-Ready (1 bộ mã nguồn chạy Web, GitHub Pages, Poki/CrazyGames, PWA Offline và bọc App iOS/Android qua Capacitor)**.

## Tính Năng Nổi Bật (Bản Thương Mại v2.0)

- **4 Trạm Chế Biến Phân Lớp (194 biến thể món đơn + Khay Gỗ Combo đa món)**:
  1. **Trạm 1 — Mì / Phở / Ramen Nóng Hổi (Lv.1)**: 3 cốt sợi × 3 nước hầm × 1–4 topping, hiệu ứng nảy lò xo 180ms, dòng nước chan từ muôi & khói nghi ngút.
  2. **Trạm 2 — Vỉ Nướng Than Hồng & Bánh Mì (Lv.4)**: nhiệt học 2 mặt thực tế (`Golden Zone 68%–88%`), lật mặt 3D, quét sốt bóng & rắc mè rang.
  3. **Trạm 3 — Chảo Chiên Giòn Ăn Kèm (Lv.8)**: nhúng giỏ dầu sôi 180°C (`Golden Zone 70%–90%`), giỏ chiên tự nảy 82%, áo sốt/lắc bột phô mai.
  4. **Trạm 4 — Quầy Pha Nước Giải Khát (Lv.12)**: đá viên lấp lánh, đồ uống chuyển màu 2 tầng Ombre có giọt sương lạnh, topping đúng tỷ trọng & cần dập nắp cơ học.
- **Sân Khấu 2.5D Diorama 3 Lớp & Bộ 55 Ảnh `.webp` Bán Tả Thực (0.36 MB)**:
  - Chuyển màu bầu trời mượt từ Hoàng hôn `17:30` → Đêm sâu `22:00` → Sương sớm `02:00`, cơn mưa rào cao điểm (`+15%`), 8 vật phẩm Decor hiển thị trực quan, khách hàng đa biểu cảm & **Khách VIP Cuối Ca Đêm (`x1.5` thưởng khi `>= 90%`)**.
  - Hỗ trợ chuyển nóng giữa **55 Ảnh `.webp`** và **Vẽ Thủ Tục Canvas** ngay trong Cài Đặt Nhanh.
- **Giữ Chân Dài Ngày & Tiện Ích**:
  - **Nhiệm Vụ Ca Đêm** (2 nhiệm vụ/đêm tự lọc theo Trạm đã mở), **6 Thành Tựu Hẻm Nhỏ**, **Sổ Ký Ức 8 Khách Quen** (món tủ + mốc 3 & 8 lần), **Chuỗi Nóng (`Hot Streak`)** và **Bảng Thống Kê Cuối Ca**.
  - **Âm thanh ASMR + Mưa Đêm & Lo-Fi Electric Piano** tổng hợp 100% bằng Web Audio API (0 KB tệp ngoài) kèm thanh trượt âm lượng độc lập.
  - **Xuất / Nhập Mã Lưu `MAB1:`** có chữ ký `checksum` chống hỏng/giả mạo, **Hướng Dẫn Nhanh 4 Trạm (`📖` / phím `H`)** và **Phím Tắt Bàn Phím** (`1–4`, `Enter`, `R`, `S`, `H`, `M`, `Esc`).

## Chơi Ngay & Triển Khai

- **Chơi 1 chạm không cần server**: Mở trực tiếp [PLAY_NOW_MVP.html](./PLAY_NOW_MVP.html) bằng Chrome, Edge hoặc Safari.
- **Phiên bản Web trực tuyến (GitHub Pages)**: Tự động kiểm định & phát hành qua `.github/workflows/deploy-pages.yml` tại `https://thanhlampro1012.github.io/Tiem_An_Dem_Hem_Nho/`.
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

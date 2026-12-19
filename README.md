# TIỆM ĂN ĐÊM HẺM NHỎ 3D (`Midnight Alley Bistro 3D`) — WebGL PBR Cozy Restaurant Game (`v3.0`)

Game bán quán ăn đêm **3D Isometric toàn màn hình (Three.js PBR + Selective HDR Bloom)** nơi đầu bếp tự đi nấu đa nhiệm trên 4 trạm bếp, bưng khay phục vụ 4 bàn ăn, gom chồng xu vàng và lau bàn giữa con hẻm mưa đêm sống động. Kiến trúc **Web-First → App-Ready** (1 bộ mã nguồn chạy mượt trên Web, GitHub Pages, Poki/CrazyGames, PWA Offline và Capacitor iOS/Android).

## Điểm Nổi Bật Bản 3D Điện Ảnh (`v3.0`)

- **Kiến Trúc Đồ Họa PBR Thủ Tục & Ánh Sáng Điện Ảnh (`src/engine3d/`)**:
  - **Vật liệu PBR 3 lớp (`map + bumpMap + roughnessMap`)**: sàn gỗ sồi hun khói có vân/mắt gỗ, đường hẻm nhựa ẩm có vũng nước phản chiếu ánh đèn neon, tường bếp gạch men trắng ngà ám khói, mái tôn lượn sóng, chụp hút khói inox xước có đèn LED 2700K chiếu trực tiếp xuống quầy bếp.
  - **Bản đồ phản xạ IBL (`PMREMGenerator`) & Selective HDR Bloom (`EffectComposer + UnrealBloomPass`)**: chỉ đèn neon dọc (`PHỞ ĐÊM`, `MÌ GIA`, `HẺM NHỎ`), dây đèn Edison, than hồng, nến bàn và đèn lồng lụa phát hào quang ấm dịu (không làm lóa nhân vật hay chén đĩa).
  - **Con hẻm đêm sống động**: người đi đường cầm ô bước qua mưa, ánh đèn pha xe ngoài hẻm quét qua mặt đường ướt, gợn sóng giọt mưa trên vũng nước, hơi khói mềm bốc từ nồi phở/bếp than, cục nóng máy lạnh quay và bóng tiếp xúc mềm dưới mọi vật thể.
- **Nhân Vật 3D Có Khớp Chuyển Động & 4 Trạm Đa Nhiệm**:
  - **Đầu bếp 3D & 8 vị khách hẻm đêm** với trang phục, phụ kiện nhận diện riêng (mũ bảo vệ, mũ nồi, tai nghe mèo, kính gọng đồng, đàn guitar đeo lưng...), tự mở ô ngoài mưa và gập ô khi bước vào quán, **ngồi gập gối thật trên ghế đẩu** và cầm đũa gắp ăn.
  - **Điều khiển tự nhiên**: `WASD` / Mũi tên, **Joystick cảm ứng Mobile**, chạm thẳng lên sàn / nhãn Trạm / phiếu bàn ăn, phím `1–4` chạy tới Trạm, cuộn chuột để Zoom và `Q`/`E` hoặc giữ chuột phải xoay nhẹ góc nhìn.
  - **9/9 Vật phẩm Decor 3D**: Đèn lồng Hội An đung đưa, rèm Noren in huy hiệu, nồi hầm đồng, mèo tam thể cuộn tròn biết gừ khi vuốt ve, kệ gia vị, đài Radio đèn điện tử, Bonsai Tùng, quạt đồng xoay và mèo Thần Tài vẫy tay.
- **Bộ Tối Ưu Cho Máy Yếu & Chế Độ Thư Giãn (`Quán & Cài đặt`)**:
  - **3 Preset 1 chạm**: `Điện Ảnh (60 FPS · Bloom)` • `Cân Bằng (60 FPS · 1.5x)` • `Máy Yếu (30 FPS · tắt Bloom, bóng đổ, mưa & blur CSS .low-end-mode)`.
  - **6 tùy chỉnh độc lập**: `30/60 FPS`, độ nét `2x/1.5x/1x/0.75x`, `Bóng đổ 3D`, `Mưa & Khói 3D`, `Hiện FPS thực tế`, `Chế độ Thư Giãn (Zen)` (khách không hết kiên nhẫn), **Âm thanh ASMR đa lớp** và **Xuất/Nhập Mã Lưu `MAB1:`**.

## Chơi Ngay & Kiểm Định

- **Chơi 1 chạm không cần server**: Mở trực tiếp [PLAY_NOW_MVP.html](./PLAY_NOW_MVP.html) bằng Chrome, Edge hoặc Safari.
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

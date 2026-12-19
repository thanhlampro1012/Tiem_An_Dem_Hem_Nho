# AGENTS.md — Quy Chuẩn Kiến Trúc & Lập Trình Cho Antigravity IDE (Anti IDE)

Tài liệu này định nghĩa bộ quy tắc bắt buộc cho AI Agent trong **Antigravity IDE (Anti IDE)** khi đọc, mở rộng hoặc chỉnh sửa dự án **Tiệm Ăn Đêm Hẻm Nhỏ (`Midnight Alley Bistro`) — 2.5D Web-First Cozy Restaurant Game**.

## 1. Triết Lý Kiến Trúc Cốt Lõi

1. **Web-First, App-Ready (1 Bộ Mã Nguồn — Đa Đích Phát Hành)**:
   - Chạy tức thì trên trình duyệt máy tính & điện thoại (60 FPS, gói tải khởi đầu nhẹ dưới 3 MB).
   - Tương thích sẵn với các cổng Web Game (**Poki**, **CrazyGames**, **Itch.io**), **PWA**, và đóng gói thẳng ra **iOS / Android App** qua **Capacitor** (`capacitor.config.ts`) hoặc PC qua **Tauri v2** mà không phải viết lại logic.
2. **Đồng Bộ Mã Nguồn 3 Lớp**:
   - `src/state/GameCore.ts` & `src/data/*.ts`: Chứa toàn bộ toán học nấu ăn, tổ hợp công thức phân lớp (`Layered Recipe Schema`), chấm điểm đơn hàng đa món (Multiset Combo Matching), kinh tế học Cấp 1–15 và bảo vệ dữ liệu lưu trữ. Lớp này **thuần khiết (pure TypeScript/ESM)**, không phụ thuộc DOM để kiểm thử tự động bằng Node.js (`tools/headless_gameplay_audit.mjs`).
   - `src/engine/`, `src/stations/`, `src/audio/`, `src/main.ts`: Lớp trình diễn 2.5D Diorama 3 lớp chiều sâu, điều khiển 4 trạm bếp cảm ứng, âm thanh ASMR Web Audio và giao diện HUD.
   - `PLAY_NOW_MVP.html`: Bản đóng gói độc lập chạy ngay 1 chạm khi mở trực tiếp bằng trình duyệt (không cần chạy server), được biên dịch đồng bộ từ mã nguồn qua `python3 tools/build_standalone_mvp.py`. **Mỗi khi sửa `src/`, bắt buộc chạy lại `build_standalone_mvp.py` và `verify_project.py`.**

## 2. Quy Tắc Kỹ Thuật Bắt Buộc (`Strict Rules`)

- **TypeScript Nghiêm Ngặt (`strict: true`)**: Không dùng `any` ngầm định; mọi cấu trúc công thức, trạm chế biến, khách hàng và dữ liệu lưu đều phải khai báo rõ kiểu trong `src/types/game.ts`.
- **Chống Tràn Khung Thời Gian (`Delta-Time Clamping`)**: Trong mọi vòng lặp `requestAnimationFrame(loop)`, biến `dt` (giây) bắt buộc phải kẹp trần `const safeDt = Math.min(Math.max(rawDt, 0), 0.1);` để khi người chơi chuyển tab hoặc điện thoại khựng nhịp, thịt nướng trên Trạm 2 và giỏ chiên trên Trạm 3 không bị nhảy vọt sang cháy khét hoặc sinh `NaN`.
- **Không Cấp Phát Bộ Nhớ Rác Trong Vòng Lặp Vẽ (`Zero-GC Particle Pool`)**: Toàn bộ hạt mưa đêm, hạt khói tô mì, tia lửa than hồng và bọt dầu sôi phải dùng mảng vòng cố định kích thước (`MAX_PARTICLES = 220`), tái sử dụng đối tượng thay vì `push/splice` liên tục ở 60Hz.
- **Bảo Đảm Mở Khóa Theo Đúng Cấp Độ Quán**:
  - **Trạm 1 (Mì / Phở / Ramen Nóng Hổi)**: Mở sẵn từ **Cấp 1**.
  - **Trạm 2 (Vỉ Nướng Than Hồng & Bánh Mì Áp Chảo)**: Mở từ **Cấp 4**.
  - **Trạm 3 (Chảo Chiên Giòn Ăn Kèm)**: Mở từ **Cấp 8**.
  - **Trạm 4 (Quầy Pha Nước Giải Khát)**: Mở từ **Cấp 12**.
  - Bộ sinh đơn hàng (`generateCustomerOrder`) **tuyệt đối chỉ sinh các món thuộc những trạm đã mở khóa** ở cấp độ hiện tại của người chơi (trừ khi người chơi bật *Chế Độ Thử Đủ 4 Trạm / Sandbox*).
- **So Khớp Khay Combo Theo Tập Hợp Đa Phần Tử (`Multiset Matching`)**: Khi khách gọi nhiều món trùng loại trong một khay Combo (ví dụ: *1 Tô Mì Cay + 2 Xiên Thịt Nướng Mật Ong + 1 Trà Đào*), thuật toán chấm điểm phải đánh dấu từng phần tử đã khớp (`usedIndices`), tuyệt đối không cho 1 xiên nướng trên khay khớp đồng thời cả 2 yêu cầu của khách.
- **Chuẩn Cảm Ứng Mobile (`Touch-First UX`)**:
  - Mọi nút chọn nguyên liệu, chuyển trạm, lật mặt nướng, nhúng giỏ chiên, dập nắp ly và giao món phải đạt kích thước vùng chạm tối thiểu `44x44 CSS px` trên màn hình hẹp `360px`.
  - Sử dụng `Pointer Events` (`pointerdown`, `pointermove`, `pointerup`, `pointercancel`) thống nhất cho cả chuột máy tính và ngón tay điện thoại; luôn xử lý `pointercancel` để không bị kẹt trạng thái đang rót nước hoặc đang giữ cần dập nắp.
- **An Toàn Lưu Trữ (`Save Sanitization`)**: Mọi trường đọc từ `localStorage` qua `SaveManager` phải lọc `Number.isFinite()`, kẹp biên hợp lệ (`coins >= 0`, `level` trong `[1, 50]`), kiểm tra chữ ký `checksum` nhẹ và tự động khôi phục trạng thái mặc định an toàn nếu dữ liệu bị hỏng.

## 3. Quy Chuẩn Đồ Họa Sân Khấu 2.5D Diorama (3 Lớp Chiều Sâu)

1. **Lớp 1 — Hậu Cảnh Xa (`Background Alley`)**: Tông màu lạnh xanh tím đêm mưa (`#0f172a` -> `#1e1b4b`), hiệu ứng đèn đường Bokeh mờ ảo, hạt mưa rơi xiên góc, bóng người che ô thỉnh thoảng đi ngang hẻm, và bầu trời tự chuyển màu theo giờ ca đêm (`17:30 Hoàng Hôn` -> `22:00 Đêm Sâu` -> `02:00 Sương Sớm`).
2. **Lớp 2 — Trung Cảnh (`Midground Stall & Customers`)**: Mái hiên gỗ, rèm vải Noren và đèn lồng đỏ vàng đung đưa nhẹ theo hàm `sin`, chú mèo tam thể nằm thở nhịp nhàng trên kệ gỗ, các vật phẩm nâng cấp Decor hiển thị trực quan khi mua, cùng khách hàng bán tả thực có hiệu ứng bước từ màn mưa mờ vào vùng nét, nhịp thở `idle`, chớp mắt và biểu cảm theo độ hài lòng.
3. **Lớp 3 — Tiền Cảnh (`Foreground Counter & Layered Food`)**: Tông vàng cam tungsten ấm (`2700K`), mặt bàn gỗ vân ấm có hắt sáng từ bếp lửa, bát đĩa và nguyên liệu xếp chồng phân lớp sắc nét kèm bóng đổ mềm dưới đáy và khói/bọt sôi động.
4. **Cơ Chế Nạp Ảnh `.webp` Linh Hoạt (`Hybrid Asset Pipeline`)**: `AssetManifest.ts` tự động ưu tiên vẽ ảnh `.webp` bán tả thực từ `public/assets/` khi tệp tồn tại, đồng thời tích hợp bộ vẽ Canvas bán tả thực nhiều lớp (có gradient khối, bóng đổ, vân thịt, lòng đào trứng chảy, bọt trà) làm lớp dự phòng tức thì để game không bao giờ hiện ô vuông lỗi ảnh.

## 4. Quy Trình Kiểm Định Bắt Buộc Sau Mỗi Chỉnh Sửa

Sau khi hoàn thành bất kỳ Pha hoặc Prompt nào trong Anti IDE, AI Agent phải chạy:

```bash
python3 tools/build_standalone_mvp.py
python3 tools/verify_project.py
```

Chỉ khi toàn bộ bài kiểm tra cấu trúc, 55 tệp `.webp`, cú pháp mã nguồn và 1.500 đơn hàng giả lập trong `verify_project.py` báo **`ALL CHECKS PASSED (100%)`**, bản cập nhật mới được coi là hoàn tất.

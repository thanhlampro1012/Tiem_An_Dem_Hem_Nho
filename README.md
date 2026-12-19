# TIỆM ĂN ĐÊM HẺM NHỎ (`Midnight Alley Bistro`) — GÓI DỰ ÁN 2.5D WEB-FIRST CHUẨN ANTI IDE (v1.3 Verified)

Dự án game bán quán ăn đêm 2.5D không khí ấm cúng, thiết kế theo kiến trúc **Web-First -> Đóng gói App sau** chuyên biệt cho **Antigravity IDE (Anti IDE)**. Hỗ trợ đầy đủ **4 Trạm chế biến (Mì/Phở nóng, Xiên nướng than hồng, Chảo chiên giòn, Pha nước 2 tầng dập nắp)**, **Khay phục vụ Combo**, **Sân khấu 3 lớp chiều sâu mưa đêm**, **Âm thanh ASMR Web Audio**, **55 tệp `.webp` mẫu** và **Trình kiểm định tự động**.

## 1. Chơi Thử Ngay 1 Chạm (Không Cần Cài Đặt Gì Cả)

- Mở trực tiếp tệp **`PLAY_NOW_MVP.html`** bằng bất kỳ trình duyệt nào (Chrome, Edge, Safari trên máy tính hoặc điện thoại).
- Muốn trải nghiệm ngay toàn bộ 4 Trạm và đơn hàng Khay Combo mà không cần cày từ Cấp 1: bấm nút **`Thử Đủ 4 Trạm (Lv.12)`** ở góc phải thanh công cụ trên cùng.

## 2. Phát Triển & Mở Rộng Trong Antigravity IDE (Anti IDE)

1. Giải nén thư mục dự án và mở trực tiếp bằng **Anti IDE**.
2. Cài đặt gói phát triển Web-First (khi máy có kết nối mạng):
   ```bash
   npm install
   npm run dev
   ```
3. Mở tệp **`MASTER_PROMPTS_5_PHA_ANTI_IDE.md`**, copy từng Prompt từ `Prompt 0.1` đến `Prompt 5.2` gửi cho AI trong Anti IDE để nâng cấp dần từng hạng mục theo đúng quy chuẩn trong **`AGENTS.md`**.
4. Sau mỗi thay đổi, chạy bộ kiểm định tự động (không cần mạng):
   ```bash
   python3 tools/build_standalone_mvp.py
   python3 tools/verify_project.py
   ```

## 3. Lộ Trình Đưa Lên Web & Bọc Thành App Di Động (iOS / Android)

- **Phát hành Web / Cổng Poki / CrazyGames / PWA**: Chạy `npm run build` để xuất thư mục `dist/` đường dẫn tương đối `./`, tải thẳng lên Vercel, Cloudflare Pages, Itch.io, Poki hoặc CrazyGames.
- **Đóng gói Native App iOS & Android**: Cấu hình `capacitor.config.ts` đã dựng sẵn; chỉ cần chạy `npm run build && npx cap add android && npx cap add ios && npx cap sync` để xuất thẳng dự án đưa lên Google Play và App Store.
- **Thay bộ đồ họa Bán tả thực cao cấp**: Làm theo đúng bảng 55 tệp trong **`ASSET_PIPELINE_55_WEBP_PROMPTS.md`** và chép đè vào `public/assets/`.

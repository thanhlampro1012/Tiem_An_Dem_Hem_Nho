# Tiệm Ăn Đêm Hẻm Nhỏ

Bạn mở một quán ăn đêm trong hẻm. Tối kéo cửa cuốn lên, khách quen lần lượt ghé, bạn nấu mì, nướng xiên, rót nước. Ai ăn xong mà còn muốn ngồi lại thì kéo ghế nghe họ kể chuyện. Đóng cửa rồi viết vài dòng nhật ký trước khi ngủ.

Game 3D chạy trong trình duyệt, chơi được trên máy tính và điện thoại, không cần cài.

**Chơi:** https://thanhlampro1012.github.io/Tiem_An_Dem_Hem_Nho/

Muốn chơi không cần mạng thì tải [PLAY_NOW_MVP.html](./PLAY_NOW_MVP.html) về rồi mở bằng Chrome, Edge hoặc Safari.

## Trong quán có gì

- **Tám khách quen, mỗi người bốn lần kể.** Chú Minh gác chung cư, Linh học vẽ, bà Sáu từng gõ hủ tiếu... Bạn trả lời sao thì lần sau họ nhớ vậy. Nghe hết chuyện, họ để lại một món đồ trên kệ của quán.
- **Bốn bếp**: mì, vỉ nướng, chảo chiên, quầy nước. Lên tay nghề mới mở thêm bếp. Mì và nước cứ để tự xong, còn đồ nướng với đồ chiên phải canh lửa.
- **Sổ quán**: nhật ký từng đêm (có chỗ để bạn tự viết), hình khách quen, đồ sắm cho quán, thực đơn, cài đặt.
- **Chế độ Thong thả** cho ai chỉ muốn ngồi nấu và nghe mưa: khách không bao giờ bỏ về.
- Tiếng Việt và tiếng Anh. Tiếng mưa, tiếng xèo và nhạc đều do máy tự tạo, không có file âm thanh nào.

## Cách chơi

| | Máy tính | Điện thoại |
|---|---|---|
| Mở cửa | kéo lên hoặc `Enter` | vuốt cửa cuốn lên |
| Nhận món | bấm phiếu kẹp trên dây | chạm phiếu |
| Đi lại | `W` `A` `S` `D` hoặc bấm vào sàn | cần xoay góc trái |
| Nấu, bưng, dọn bàn | `Space` | nút vàng |
| Đổi góc nhìn | `V` | Khác, Đứng vào bếp |
| Mở sổ quán | `B` | Sổ quán |
| Chụp hình | `P` | Khác, Chụp hình |

Quán được lưu ngay trong trình duyệt. Muốn chuyển sang máy khác thì vào Sổ quán, Cài đặt, lấy mã rồi dán ở máy kia.

## Chạy và sửa

Cần Node 22.18 trở lên và Python 3.

```bash
npm install
npm run dev
```

Sửa xong thì chạy đủ bốn lệnh này, dòng cuối phải là `ALL CHECKS PASSED (100%)`:

```bash
npx tsc --noEmit
npx vite build
python tools/build_standalone_mvp.py
python tools/verify_project.py
```

| Thư mục | Nội dung |
|---|---|
| `src/data/` | thực đơn, khách, lời thoại (`Conversations.ts`), nhật ký (`Diary.ts`), chữ hai thứ tiếng |
| `src/state/` | chấm điểm món, tiền, tay nghề, lưu game. Không đụng tới DOM nên kiểm được bằng Node |
| `src/engine3d/` | cảnh 3D dựng bằng Three.js: quán, bếp, khách, kệ kỷ vật, mưa, góc nhìn |
| `src/ui/` | cửa cuốn, khung trò chuyện, sổ quán |
| `src/audio/` | âm thanh tạo bằng Web Audio |
| `tools/` | đóng gói bản một file và các bài kiểm |

Đóng gói thành app điện thoại bằng Capacitor: `npm run build && npx cap add android && npx cap sync`.

Phông chữ: Lalezar, Signika và Patrick Hand, đều theo giấy phép SIL Open Font License.

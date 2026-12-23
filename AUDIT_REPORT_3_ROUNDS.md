# BIÊN BẢN KIỂM THỬ & KIỂM ĐỊNH CHÉO 3 VÒNG — TIỆM ĂN ĐÊM HẺM NHỎ (`v1.3 Verified`)

Tài liệu ghi nhận kết quả thực thi 3 vòng kiểm thử tự động và rà soát chéo trên toàn bộ gói dự án **Tiệm Ăn Đêm Hẻm Nhỏ (`Midnight Alley Bistro` — 2.5D Web-First Anti IDE)** trước khi đóng gói bàn giao.

## Vòng Kiểm Thử 1 — Kiểm Định Cấu Trúc, 55 Tài Nguyên `.webp`, Trình Biên Dịch & Toán Học Tổ Hợp

- **Phạm vi kiểm tra**:
  - Đối chiếu 28 tệp mã nguồn & cấu hình cùng bộ 14 Master Prompts (từ `Prompt 0.1` đến `Prompt 5.2`).
  - Sinh và kiểm định 55 tệp `.webp` trong `public/assets/` khớp 1-1 với `src/data/AssetManifest.ts` và `ASSET_PIPELINE_55_WEBP_PROMPTS.md`.
  - Biên dịch toàn bộ 12 module TypeScript nghiêm ngặt sang ESM Node.js và bản đơn lẻ `PLAY_NOW_MVP.html`.
- **Phát hiện & Đã vá triệt để ở Vòng 1**:
  1. Chuẩn hóa phân loại kênh màu WebP giữa 53 sprite tách nền (`RGBA` có kiểm tra điểm ảnh góc `alpha == 0`) và 2 lớp nền toàn khung (`bg_rainy_alley`, `fg_wood_counter`), tổng dung lượng chỉ **0.34 MB** (dưới ngưỡng 3.0 MB).
  2. Nâng cấp bộ xóa kiểu theo độ sâu ngoặc cân bằng trong `tools/build_standalone_mvp.py` để hỗ trợ đầy đủ kiểu trả về inline object nhiều dòng, tham số kiểu hàm mũi tên `() => number` và hàm mũi tên không tham số `(): void =>`.
  3. Chuẩn hóa hàm `clampDeltaTime` trả về `0` an toàn cho mọi đầu vào không hữu hạn (`NaN`, `Infinity`, số âm) và kẹp trần `0.1s` cho mọi trường hợp giật khung hình hữu hạn.

## Vòng Kiểm Thử 2 — Kiểm Định Vòng Đời 4 Trạm, Khay Combo Đa Phần Tử & Đường Cong Kinh Tế 1.500 Đơn Hàng

- **Phạm vi kiểm tra**:
  - Chạy giả lập Node.js trên **1.500 đơn hàng** xuyên suốt Cấp 1 -> Cấp 15 và chế độ Sandbox, kiểm tra tính bất biến thứ tự món trên khay, chống khớp trùng phần tử (`Multiset Matching`) và phục hồi dữ liệu lưu trữ từ bản sao lưu khi bản chính sai `checksum`.
  - Giả lập thao tác người chơi thật trên DOM qua cả 4 Trạm (Mì nóng, Nướng lật than hồng, Chiên giỏ dầu sôi, Pha nước 2 tầng dập nắp) đặt đủ 4 món lên Khay Combo.
- **Phát hiện & Đã vá triệt để ở Vòng 2**:
  1. **Vòng đời khách hết kiên nhẫn (`Patience Timeout`)**: Bổ sung `handleCustomerWalkOutTimeout()` để khi thanh kiên nhẫn về `0`, khách tự rời hiên mưa, cập nhật tiến độ ca đêm và đón lượt khách kế tiếp (hoặc khép ca sau 6 lượt) thay vì đứng chờ vô hạn.
  2. **Mở khóa nút đặt món theo nhiệt thực tế**: Tự động cập nhật trạng thái nút `+ Đặt Lên Khay Phục Vụ` ngay khoảnh khắc nhiệt nướng (Trạm 2) hoặc độ giòn chiên (Trạm 3) vượt ngưỡng chín tối thiểu `25%`, ngăn người mới vô tình gắp thịt sống `0%` lên khay.
  3. **Liên kết Pipeline `.webp` tùy biến**: Tích hợp `USE_CUSTOM_WEBP_SPRITES` và `tryDrawCustomSprite` kèm bóng đổ tiếp xúc mềm trong `DioramaStage.ts`.

## Vòng Kiểm Thử 3 — Kiểm Định Đa Màn Hình (Mobile Dọc & Ngang Thấp), Chống Chồng Lấn Timer & Giải Nén Phòng Sạch (`Clean-Room Unzip`)

- **Phạm vi kiểm tra**:
  - Kiểm toán bố cục hiển thị trên cả điện thoại dọc (`360x800`), điện thoại xoay ngang chiều cao thấp (`667x375`, `844x390`) và máy tính (`1280x720`), kiểm tra mọi nút chạm `>= 44px`.
  - Giải nén gói `.zip` đầu ra vào thư mục phòng sạch độc lập `/tmp/` và chạy lại toàn bộ `build_standalone_mvp.py` + `verify_project.py` để xác nhận gói ZIP tự chủ 100%, không chứa rác bộ nhớ đệm.
- **Phát hiện & Đã vá triệt để ở Vòng 3**:
  1. **Bố cục chia đôi 2 cột thông minh khi xoay ngang điện thoại**: Bổ sung `@media (max-height: 540px) and (min-width: 560px)` chuyển `.workspace-split` sang bố cục 2 cột (Trái: Sân khấu 2.5D Diorama; Phải: 4 Tab Trạm + Bảng nguyên liệu + Khay Combo) giúp không bị ép hẹp vùng cuộn trên màn hình ngang.
  2. **Chống nháy thông báo & Đặt lại tiến trình an toàn**: Quản lý `clearTimeout(toastTimeoutId)`, gộp gọn thông báo khi vừa giao món vừa lên cấp, và bổ sung nút **Đặt Lại Tiến Trình Quán (xác nhận 2 chạm)** ngay trong cửa sổ Cửa Hàng để tiện kiểm thử trong Anti IDE.
  3. **Kết quả kiểm định cuối cùng trên gói ZIP phòng sạch**: **6/6 hạng mục đạt 100% PASS** (`194` biến thể món đơn phân lớp, mở Trạm 2 ở đơn thứ `6`, Trạm 3 ở đơn thứ `20`, Trạm 4 ở đơn thứ `43`, `0` lỗi cú pháp hay rò rỉ bộ nhớ).

## Vòng Kiểm Định Mở Rộng v2.0 — Hoàn Thiện 12 Master Prompts (Pha 0–5), 14 Vòng Cải Thiện / Vá Lỗi & Build Thương Mại Thực Tế

- **Phạm vi nâng cấp & kiểm định thực tế**:
  - Thực thi trọn bộ 12 Master Prompts (Pha 0 → Pha 5) cùng 14 vòng lặp cải thiện, săn lỗi và vá triệt để.
  - Nâng cấp toàn bộ **55 ảnh `.webp`** bán tả thực khử răng cưa 2x (`0.36 MB < 3.0 MB`), nối đủ **55/55** tài nguyên vào `DioramaStage.ts` và bật `USE_CUSTOM_WEBP_SPRITES = true` kèm fallback tức thì.
  - Bổ sung Nhiệm Vụ Ca Đêm (khóa chặt theo Trạm đã mở), 6 Thành Tựu Hẻm Nhỏ, Khách VIP Cuối Ca Đêm (`x1.5` khi `>= 90%`), Cài Đặt Nhanh (đổi WebP/Canvas, thanh trượt âm lượng, Xuất/Nhập mã lưu `MAB1:`), Hướng Dẫn Nhanh 4 Trạm (`H`), PWA Service Worker `v2` (`Network-First` HTML + `Cache-First` Assets) và workflow CI/CD GitHub Pages `.github/workflows/deploy-pages.yml`.
- **Các nhóm lỗi quan trọng đã phát hiện & vá triệt để**:
  1. **Hiển thị Retina DPR**: chuẩn hóa tọa độ logic CSS + `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)` và co giãn tỷ lệ sprite theo chiều cao màn hình để tránh thu nhỏ 1/2 trên màn hình Retina và tràn khung ở chiều cao thấp `180px`.
  2. **Zero-GC & 60/120Hz**: phân vùng vòng đệm 220 hạt (`0..129` mưa, `130..219` bếp/cảm xúc), chuẩn hóa tốc độ sinh hạt theo `dt`, loại bỏ cấp phát `Set`/object thừa trong vòng lặp `60Hz` và tự tạm dừng khi ẩn tab (`document.hidden`).
  3. **Trình biên dịch & Kiểm định Windows**: vá `build_standalone_mvp.py` hỗ trợ khai báo `let foo: type;` và kiểu lồng ngoặc `as unknown as { ... { ... } }`; vá mã hóa UTF-8 Windows trong `verify_project.py`.
  4. **An toàn logic gameplay & PWA**: chống thừa hưởng nhiệt khi đổi cốt nướng/chiên, mở nắp lại khi chỉnh ly đã dập, chặn phím tắt khi gõ `<input>`, tách thưởng Thành Tựu 1 lần khỏi doanh thu ca đêm x2, nâng cấp `sw.js` lên `Network-First` cho HTML và chống tràn nút HUD trên mobile `360px`.
- **Kết quả kiểm định thực tế**:
  - `npx tsc --noEmit`: **0 lỗi** (`strict`, `noUnusedLocals`, `noUnusedParameters`).
  - `npx vite build`: **PASS** (`dist/index.html` ~27 kB / `7 kB` gzip, JS bundle ~130 kB / `40 kB` gzip).
  - `python tools/verify_project.py`: **6/6 PASS (100%)** (`55/55` ảnh `.webp` khớp & nối đủ, `46` DOM IDs, `1.500` đơn giả lập, `Lv4@12`, `Lv8@38`, `Lv12@70`, VIP/Quests/Achievements/Save/AssetLoader 100%).

## Vòng Kiểm Định Toàn Diện 3D (`v1.4.1 Full-Stack Audit`)

- **Kiến trúc 3D thực tế (`30` tệp trong `src/`, `16.800+` dòng code)**:
  - Động cơ 3D PBR (`Three.js` + `PMREMGenerator` IBL + `Selective HDR Bloom` khởi tạo lười tiết kiệm 13 RenderTarget VRAM ở `Máy Yếu` + `ProceduralPBR` Normal Map).
  - 4 Trạm đa nhiệm (gồm nướng 2 mặt độc lập `sideAHeat`/`sideBHeat`, Chế độ Đầu Bếp Thật `+15% Xu`), Tiệc Tri Ân Hẻm Đêm lưu bền vào `SaveDataV1`, Bé Phụ Bếp 3D (`Lv.0–3`), 4 Sự Kiện Đêm + Món Tủ `+30%`, Thâu Đêm Vô Tận, 8 khách mốc 10 riêng, 3 kênh Radio Lo-Fi và 3 chủ đề ánh sáng 3D.
- **Các nhóm lỗi sâu đã rà soát & vá triệt để**:
  1. **Lõi Gameplay & Save**: siết công thức chấm điểm nhiệt/dập nắp (món sống 0%, cháy nặng, chưa dập nắp không còn PASS; hơi cháy không đạt Perfect/VIP), sửa ưu tiên số món khớp trong ghép Khay Combo, chặn `stepFryerHeat` hồi sinh món cháy, chỉ tính `totalServed`/`customerVisits`/Ký Ức/Endless khi đơn PASS, tách khóa mua đồ khỏi Sandbox trên `file:`/`localhost`, chặn skip đêm miễn phí qua Endless, kẹp `customerPerfects` về `0` khi khách 0 lượt ghé và mở rộng Checksum (giữ tương thích ngược v1.3/v1.4).
  2. **3D Engine & Đồ Họa**: sửa deadlock đường đi Bé Phụ Bếp & Đầu Bếp quanh Bàn 1 bằng waypoint hành lang thoáng, sửa `#counter-prep-bar` treo ở FPS & đổi góc nhìn `V` giữa Counter Mode, sửa tên class CSS popup 3D (`.world-float-popup`), sửa gắp món cháy Mặt 1, sửa 5 lỗi xuyên/lơ lửng prop 3D, mở khóa bầu trời `SkyDome` trong suốt cho 3 chủ đề & chu kỳ đêm, chuyển `WorldOverlay3D` sang GPU `translate3d` có escape HTML, tắt hẳn `PointLight` ẩn bằng `.visible = false`, dọn sạch `bloomPass`/`outputPass`/`rippleGeo`/`DISH_*_CACHE` khi `dispose()`.
  3. **Input, Mobile, A11y, Audio & SDK**: tách `pointercancel` khỏi `pointerup`, chặn tap ma sau pinch, chặn cướp phím `Ctrl/Meta/Alt`, nâng `z-index` menu & hạ `#counter-prep-bar` dưới modal, chống chồng đè Mobile `360px` & ngang `844×390`, thêm focus trap + `prefers-reduced-motion` + thanh nhảy nhanh Shop, vá iOS Safari `'interrupted'` audio + Master Limiter + `disconnect()` AudioNode + tách cờ pause quảng cáo, thêm timeout 20s cho CrazyGames Rewarded Ad & nút Back Android Capacitor.
- **Kết quả kiểm định sau khi đóng gói lại**: `tsc --noEmit` (0 lỗi), `vite build` (chunk-split Three.js), `build_standalone_mvp.py` (`PLAY_NOW_MVP.html`), `verify_project.py` (**7/7 PASS 100%**, `1.500 + 600` đơn hàng + kiểm thử chống hồi quy).

## Chuỗi Kiểm Tra & Cải Tiến Liên Tục 5 Vòng (`v2.0 Verified — 8/8 Checks`)

- **Vòng 1 (Rà soát hậu vá & Fix 15 lỗi)**: Khớp 8/8 món tủ khách quen (`Regulars.ts`), loại `z=6.72` khỏi hành lang để sửa deadlock bàn Patio 4–5, gắn `userData['shared']` cho texture PBR chống double-dispose, đổi trăng khuyết trong suốt nền động, sửa lệch tọa độ tủ phở/vợt trụng/muôi, đảo dấu `zIndex` nhãn bếp/bàn, sửa giao Bar trực tiếp khi đầy khay, thoát Counter Mode FPS (`#btn-counter-exit`), xả VRAM `EffectComposer` khi chuyển `low`, ref-count bộ lọc Lo-Fi tránh cắt đuôi hợp âm, và bảo vệ nút Tiệc Hẻm Đêm ở Endless.
- **Vòng 2 (UX Trạm, Món Quen & Song Ngữ 100%)**: Thêm live badge đếm đơn + trạng thái nấu/vàng/cháy/châm bếp trên `#quick-station-bar`, chấm màu phân trạm trên `#order-tickets-rail`, cơ chế **Món Quen (`Regular's Usual`, +25% Tip)** kèm lời thoại ngữ cảnh (mèo/gần sáng) cho 8 khách quen và phủ 100% song ngữ VI/EN (92 I18n keys + 35 nguyên liệu + 9 Decor + 6 Thành Tựu + 8 khách + 16 ký ức + mọi toast/nhãn 3D).
- **Vòng 3 (Tối ưu 60 FPS Mobile & Check 8/8 Tự Động)**: Batch **75 `InstancedMesh`** cho nhà phố/cửa sổ/trúc/chậu cây/đèn dây/gợn nước/bàn ghế/vỉ nướng/nhân vật (giảm từ >850 xuống **507 draw objects** toàn cảnh) + bộ đệm `Characters3D` dùng chung Zero-GC; xây dựng `tools/engine3d_unit_audit.mjs` làm **Check 8/8** kiểm định 132 cặp pathfinding (phát hiện & vá lỗi kẹt mép nam bàn Patio `resolveTableCollision`), Station/Customer 3D, Audio iOS, ngân sách draw-call và độ phủ I18n.
- **Vòng 4 (Nhịp Đêm 3 Hồi, Tactile Cooking & Món 3D)**: Triển khai nhịp 3 hồi (Mở hàng → Cao Điểm 22:00 → Đêm muộn VIP) + **Kitchen Flow** (+12% tốc độ chạy khi chuỗi `>=3`) + phân hóa Sự Kiện Đêm; thêm cửa sổ **Canh Rót Vàng (+5 Xu)** tùy chọn có thanh mục tiêu trực quan, nâng cấp **Bé Phụ Bếp Lv.3 tự châm bếp**, và làm đẹp **Món 3D cận cảnh** (ly Ombre 2 tầng thật theo `DRINK_LIQUIDS`, thạch dừa trong suốt, xiên nướng chuyển sém động & vòng sáng trạng thái trạm).
- **Vòng 5 (Hẻm Mưa, Mobile 1 Tay, Tab Shop, 55 `.webp` v3.0 & QA Tổng Lực)**: Thêm hiệu ứng khách giũ/gập ô kèm giọt nước & âm thanh `playUmbrellaClose`, đèn hoa đăng bay `InstancedMesh`, ánh đèn lồng lắc đồng bộ gió, Dash FOV spring tôn trọng `prefers-reduced-motion`, ẩn joystick ở Overview Mobile 1 tay (cả dọc & ngang), nâng cấp **Tab Cửa Hàng** chuẩn ARIA (`role="tablist"`/`min-height: 44px`) + chấm vàng báo đủ Xu nâng cấp, tái sinh **55 ảnh `.webp` v3.0** (`0.53 MB`), và vá dứt điểm toàn bộ **12 phát hiện** từ subagent `Final Round-5 QA Auditor` (frustum culling `InstancedMesh` động, chi phí phụ bếp, dọn sạch `EnvironmentFx3D.dispose()`, lật xiên không úp khay gỗ, rót 2 tầng nước liền mạch, ưu tiên thoại Visit-9/10 & dịch sạch toast EN).
- **Kết quả kiểm định cuối cùng**: `npx tsc --noEmit` (**0 lỗi**), `npx vite build` (**PASS**), `python tools/build_standalone_mvp.py` (**PASS**), `python tools/verify_project.py` (**8/8 ALL CHECKS PASSED 100%**).


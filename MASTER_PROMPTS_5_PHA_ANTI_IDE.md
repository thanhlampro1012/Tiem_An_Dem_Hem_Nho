# BỘ MASTER PROMPTS 5 PHA CHI TIẾT — TIỆM ĂN ĐÊM HẺM NHỎ (2.5D WEB-FIRST ANTI IDE)

Bộ **12 Master Prompts** chia làm **6 chặng (Pha 0 đến Pha 5)** được thiết kế chuyên biệt để bạn mở thư mục dự án trong **Antigravity IDE (Anti IDE)** và yêu cầu AI nâng cấp, mở rộng hoặc tinh chỉnh sâu từng hệ thống từ bản MVP sẵn có lên bản thương mại hoàn chỉnh (phát hành Web, Poki/CrazyGames và đóng gói App iOS/Android qua Capacitor).

## Quy Tắc Chạy Master Prompts Đạt Độ Chính Xác Cao Nhất Trong Anti IDE

1. **Chạy từng Prompt một**: Mỗi lượt chỉ copy-paste đúng **1 Prompt** (ví dụ `Prompt 1.1`) vào khung chat của Anti IDE. Tuyệt đối không dán gộp cả 5 Pha vào một tin nhắn để tránh AI cắt bớt chi tiết.
2. **Kiểm tra trực quan giữa các Prompt**: Sau mỗi Prompt, chạy `python3 tools/build_standalone_mvp.py && python3 tools/verify_project.py` (hoặc `npm run dev`), mở trình duyệt bấm chơi thử 1–2 đơn hàng để cảm nhận độ mượt trước khi sang Prompt kế tiếp.
3. **Mở phiên Chat mới (`New Chat`) sau mỗi Pha**: Khi xong trọn 1 Pha (ví dụ xong `Prompt 2.4`), hãy mở `New Chat` mới trong Anti IDE. Tệp `AGENTS.md` ở thư mục gốc sẽ tự động giữ ngữ cảnh kiến trúc sạch sẽ, giúp AI không bị loãng bộ nhớ.

## PHA 0 — KHỞI TẠO KIẾN TRÚC CHUẨN, TOÁN HỌC THỰC ĐƠN PHÂN LỚP & HỆ THỐNG LƯU TRỮ

### Prompt 0.1 — Kiểm Định Khung Kiến Trúc Đồng Bộ 3 Lớp & Thực Đơn Tổ Hợp Phân Lớp (`Layered Recipe Schema`)

```text
Hãy đọc kỹ tệp AGENTS.md và kiểm tra toàn bộ cấu trúc thư mục dự án Tiệm Ăn Đêm Hẻm Nhỏ.
Nhiệm vụ của bạn trong bước này:
1. Rà soát và hoàn thiện hệ thống kiểu dữ liệu nghiêm ngặt trong `src/types/game.ts` và cấu hình thực đơn phân lớp trong `src/data/RecipesConfig.ts` cho đủ 4 Trạm chế biến:
   - Trạm 1 (`noodle`, mở từ Cấp 1): 3 loại cốt sợi (Mì Ramen vàng, Bánh phở tươi, Miến dong) x 3 loại nước hầm (Hầm xương trong, Cay đỏ Tứ Xuyên, Miso kem béo) x 4 loại topping có thể chọn từ 1 đến 4 món (Thịt xá xíu thái lát, Trứng lòng đào chảy vàng, Tôm đỏ bóc vỏ, Hành ngò tươi).
   - Trạm 2 (`grill`, mở từ Cấp 4): 3 loại cốt nướng (Xiên thịt heo nướng than, Xiên bò cuộn nấm, Bánh mì bơ áp chảo) x trạng thái nướng 2 mặt chuẩn điểm vàng giòn (`Golden Zone 68%–88%`) x 3 loại sốt quét bóng (Mật ong khói, Sốt cay đỏ, Bơ tỏi thảo mộc) x tùy chọn rắc mè rang.
   - Trạm 3 (`fryer`, mở từ Cấp 8): 3 loại cốt chiên (Gà rán giòn, Há cảo áp giòn, Khoai tây cắt múi) x độ chiên vàng giòn trong dầu sôi (`Golden Zone 70%–90%`) x 3 loại sốt/bột lắc (Sốt chua ngọt, Bột phô mai hoàng kim, Muối ớt tỏi).
   - Trạm 4 (`drink`, mở từ Cấp 12): Tùy chọn xúc đá viên x 4 nền đồ uống chuyển màu 2 tầng Ombre (Trà đào cam sả, Trà sữa đường đen, Soda việt quất bạc hà, Trà tắc mật ong) x 3 loại topping (Đào miếng vàng, Trân châu đường đen, Thạch dừa giòn) x thao tác dập nắp ly kín.
2. Trong `src/state/GameCore.ts`, đảm bảo hàm sinh đơn hàng `generateCustomerOrder(level, sandboxAllStations)` chỉ sinh món thuộc các trạm đã mở ở `level` hiện tại, hỗ trợ đơn lẻ (1 món) ở cấp thấp và đơn Khay Combo (2–4 món phối hợp nhiều trạm, nhận thưởng `+25% Combo Bonus`) khi đã mở nhiều trạm.
3. Đảm bảo thuật toán chấm điểm `evaluateTrayAgainstOrder(tray, order)` sử dụng so khớp đa tập hợp (Multiset Matching có đánh dấu `matchedIndices`), tính điểm chính xác theo từng thành phần đúng, cộng thưởng độ chín vàng giòn (`Golden Zone`) và tốc độ phục vụ, đồng thời không bao giờ cho 1 món trên khay khớp trùng 2 slot giống nhau của khách.
4. Cập nhật bản chạy ngay qua `python3 tools/build_standalone_mvp.py` và chạy `python3 tools/verify_project.py` đảm bảo đạt 100% PASS.
```

### Prompt 0.2 — Củng Cố `SaveManager` Chống Lỗi Dữ Liệu, `PlatformBridge` & Khung Giao Diện Thích Ứng Mọi Màn Hình

```text
Đọc AGENTS.md và kiểm tra `src/state/SaveManager.ts`, `src/platform/PlatformBridge.ts` cùng bố cục CSS/Canvas đáp ứng đa thiết bị.
Hãy thực hiện các yêu cầu sau:
1. Trong `SaveManager.ts`, hoàn thiện cơ chế lưu/tải tự động vào `localStorage` với khóa phiên bản `tiem_an_dem_save_v1`:
   - Có hàm `sanitizeSaveData(raw)` lọc triệt để mọi giá trị `NaN`, `Infinity`, số âm, kiểu dữ liệu sai hoặc mảng Decor không tồn tại trong cấu hình.
   - Đính kèm mã kiểm tra `checksum` nhẹ; nếu phát hiện chuỗi JSON hỏng hoặc chữ ký sai lệch bất thường, tự động khôi phục các trường hợp lệ hoặc quay về bản sao lưu gần nhất (`tiem_an_dem_save_backup_v1`) mà không làm văng game.
2. Trong `PlatformBridge.ts`, chuẩn hóa lớp giao tiếp đa nền tảng tự động nhận diện môi trường:
   - Nếu có `window.PokiSDK` hoặc `window.CrazyGames`: bọc an toàn các sự kiện `gameplayStart()`, `gameplayStop()`, `happyTime()` (khi phá kỷ lục doanh thu ca đêm hoặc mở trạm mới), và `requestRewardedBreak()` (tắt tiếng tạm thời khi xem quảng cáo thưởng x2 tiền ca đêm, bật lại tiếng ngay khi xong).
   - Nếu chạy trên Capacitor Native hoặc trình duyệt di động có `navigator.vibrate`: cung cấp hàm `triggerHaptic('light' | 'medium' | 'success')` phản hồi xúc giác nhẹ khi gắp nguyên liệu, lật mặt nướng vàng giòn và kéo cần dập nắp ly.
3. Đảm bảo khung hiển thị tự động thích ứng mượt từ màn hình dọc điện thoại hẹp (`360x800`, `390x844`) tới màn hình ngang máy tính bảng/PC (`1280x720`, `1920x1080`), giữ mọi nút thao tác có vùng chạm tối thiểu `44x44px`.
4. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py` để xác nhận không có lỗi phát sinh.
```

## PHA 1 — SÂN KHẤU 2.5D DIORAMA 3 LỚP CHIỀU SÂU & KHÁCH HÀNG BÁN TẢ THỰC CÓ HỒN

### Prompt 1.1 — Nâng Cấp Sân Khấu 2.5D 3 Lớp: Hẻm Đêm Mưa Bokeh, Chu Kỳ Hoàng Hôn -> Rạng Sáng & Nội Thất Đung Đưa

```text
Đọc AGENTS.md và nâng cấp chiều sâu thị giác trong `src/engine/DioramaStage.ts` theo đúng thủ pháp điện ảnh 3 lớp ("Ngoài trời mưa lạnh mờ ảo — Bên trong bếp lửa ấm sắc nét"):
1. Lớp 1 — Hậu cảnh xa (Con hẻm đêm ngoài quán):
   - Vẽ bầu trời và mặt đường đá ướt có phản chiếu ánh đèn neon mờ (hiệu ứng Bokeh mềm 40% độ tương phản) chuyển màu mượt mà theo tiến độ thời gian của mỗi Ca Đêm:
     + Đầu ca (`17:30 – 19:30`): Tông Hoàng hôn tím cam trầm (`#2b1d3d` -> `#6b304b`).
     + Giữa ca (`19:30 – 23:30`): Tông Đêm sâu xanh chàm lạnh (`#0b132b` -> `#1c2541`).
     + Cuối ca (`23:30 – 02:00`): Tông Sương đêm xanh lam mờ ảo (`#112233` -> `#274059`) kèm lớp sương là là mặt đất.
   - Hệ hạt mưa xiên góc tái sử dụng từ Object Pool cố định (không cấp phát mảng mới mỗi khung hình), kèm vệt nước bắn nhẹ dưới hiên và bóng khách bộ hành che ô thỉnh thoảng lướt ngang đầu hẻm xa.
2. Lớp 2 — Trung cảnh (Không gian quán ấm cúng):
   - Dựng mái hiên gỗ, dây đèn vàng, đèn lồng lụa đỏ cam đung đưa nhẹ theo dao động điều hòa lệch pha (`Math.sin(t * 1.4 + phase)`) và tấm rèm vải Noren khẽ lay động mỗi khi có khách mới vén rèm bước vào.
   - Vẽ chú mèo tam thể nằm trên kệ gỗ cạnh chiếc đài radio cũ: ngực mèo phập phồng theo nhịp thở êm, đuôi khẽ phe phẩy và đôi lúc có nốt nhạc Lo-fi nhỏ bay lên từ đài radio khi bật nhạc.
   - Hiển thị trực quan toàn bộ 8 món nâng cấp Decor từ `DecorUpgradesConfig.ts` ngay tại vị trí thực trong quán khi người chơi đã mở khóa.
3. Lớp 3 — Tiền cảnh (Mặt quầy gỗ & Hắt sáng bếp lửa):
   - Tạo quầng sáng ấm `2700K` hắt nhẹ lên vân bàn gỗ và dao động ấm áp khi bếp hầm hoặc vỉ than hồng đang hoạt động.
4. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py` kiểm định hiệu năng và bộ nhớ hạt.
```

### Prompt 1.2 — Hệ Thống Khách Hàng Bán Tả Thực Đa Biểu Cảm & Hội Thoại Câu Chuyện Hẻm Đêm

```text
Đọc AGENTS.md, `src/data/CustomersStoryConfig.ts` và `src/engine/DioramaStage.ts` để nâng cấp chiều sâu nhân vật khách mua hàng:
1. Hiệu ứng xuất hiện & rời quán có chiều sâu không gian:
   - Khi khách mới tới, nhân vật bước lên từ lớp mờ mưa đêm phía xa (tỷ lệ thu phóng `0.86 -> 1.0`, độ rõ nét tăng dần vào vùng ánh đèn vàng trước quầy) kèm hiệu ứng tấm rèm Noren khẽ lay.
   - Khi nhận xong món, khách nâng khay/túi đồ gật đầu cảm ơn rồi rẽ bước ra hẻm.
2. Hoạt ảnh sống động nhiều lớp (Multi-layer Character Life):
   - Nhịp thở tự nhiên (`idle breathing` co giãn nhẹ bờ vai 1.5%), chớp mắt ngẫu nhiên mỗi 2.8–4.5 giây (nhắm mắt 0.14 giây).
   - Hướng nhìn đồng tử mắt tinh tế liếc theo vị trí món ăn đang chế biến ở trạm hiện tại.
   - 4 trạng thái biểu cảm khuôn mặt rõ rệt theo thanh kiên nhẫn và kết quả giao món: Háo hức mới vào -> Chờ đợi bình thường -> Sốt ruột nhìn đồng hồ (khi kiên nhẫn dưới 30%) -> Rạng rỡ hạnh phúc có hiệu ứng tim/ánh sao ấm khi món đạt điểm `>= 85%`.
3. Bong bóng hội thoại ngắn gọn tinh tế:
   - Hiển thị lời chào/tâm sự đời thường đúng cá tính từng vị khách trong `CustomersStoryConfig.ts` (bác bảo vệ trực ca khuya, cô sinh viên mỹ thuật trú mưa, anh tài xế công nghệ, nhạc sĩ độc lập, bà cụ xóm trong...) kèm phiếu gọi món trực quan bằng biểu tượng rõ nét.
4. Biên dịch lại bản `PLAY_NOW_MVP.html` và chạy `python3 tools/verify_project.py` đảm bảo 100% PASS.
```

## PHA 2 — TINH CHỈNH CẢM GIÁC TAY (GAME JUICE) CHO CẢ 4 TRẠM BẾP & KHAY COMBO

### Prompt 2.1 — Trạm 1: Mì / Phở / Ramen Nóng Hổi (Xếp Lớp Nguyên Liệu, Sóng Nước Hầm & Khói Nghi Ngút)

```text
Đọc AGENTS.md và nâng cấp trải nghiệm chế biến cận cảnh của Trạm 1 (`noodle`) trong `src/stations/StationControllers.ts` và bộ vẽ món ăn:
1. Chuẩn hóa quy trình thao tác mượt trên cả chuột lẫn ngón tay cảm ứng:
   - Bước 1: Đặt cốt sợi vào tô gốm có hiệu ứng nảy đàn hồi (`Spring scale: 0.82 -> 1.06 -> 1.0` trong 180ms).
   - Bước 2: Múc muôi nước hầm chan vào tô — hiển thị dòng nước rót xuống, mực nước trong tô dâng êm kèm gợn sóng bề mặt và ánh váng bóng bẩy khác biệt rõ giữa 3 loại nước (Hầm xương vàng trong, Cay Tứ Xuyên đỏ sánh có váng ớt, Miso kem ngậy).
   - Bước 3: Gắp xếp các topping lên mặt tô ở tọa độ bố cục đẹp như chụp ảnh ẩm thực (lát thịt xếp vòng cung, trứng lòng đào cắt đôi thấy rõ lòng đỏ sánh cam ở tâm, tôm cong đỏ au, hành ngò rắc điểm xuyết trên cùng).
2. Sinh lọn khói hơi nóng mềm mại bay lên liên tục từ tô mì đã chan nước dùng (sử dụng Object Pool chung) và nút "Đặt Lên Khay / Làm Lại Tô" phản hồi tức thì.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

### Prompt 2.2 — Trạm 2 (Mở Cấp 4): Vỉ Nướng Than Hồng & Bánh Mì Áp Chảo (Toán Học Nhiệt 2 Mặt & Phết Sốt Bóng)

```text
Đọc AGENTS.md và nâng cấp Trạm 2 (`grill`) trong `src/stations/StationControllers.ts` cùng logic nhiệt học trong `src/state/GameCore.ts`:
1. Hoàn thiện mô phỏng nướng 2 mặt theo thời gian thực (`sideAProgress` và `sideBProgress` từ `0%` đến `120%`, kẹp `safeDt <= 0.1s`):
   - `0% – 67%`: Còn sống / chưa đủ giòn.
   - `68% – 88%`: **Vùng Vàng Giòn Hoàn Hảo (`Golden Zone`)** — bề mặt chuyển màu nâu cánh gián cháy cạnh hấp dẫn, phát hiệu ứng tia sáng vàng nhỏ và rung xúc giác nhẹ báo hiệu thời điểm lật mặt hoặc gắp ra.
   - `89% – 100%+`: Quá lửa / sém khét (bốc khói xám nhẹ và trừ điểm chất lượng).
2. Hiệu ứng thị giác vỉ than hồng:
   - Các viên than bên dưới vỉ sắt phát sáng đỏ cam nhịp nhàng, bắn các hạt tàn lửa nhỏ li ti bay lên khi có xiên thịt hoặc bánh mì đặt trên vỉ.
   - Khi người chơi bấm/chạm "Lật Mặt", xiên nướng tung nhẹ lên xoay lật mượt mà; khi chọn "Quét Sốt" và "Rắc Mè", lớp ánh bóng (`Specular Glaze`) phủ đều lên bề mặt miếng nướng.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py` kiểm tra toàn bộ ca test nhiệt học.
```

### Prompt 2.3 — Trạm 3 (Mở Cấp 8): Chảo Chiên Giòn Ăn Kèm (Nhúng Giỏ Dầu Sôi 180°C & Lắc Gia Vị)

```text
Đọc AGENTS.md và nâng cấp Trạm 3 (`fryer`) trong `src/stations/StationControllers.ts` và `src/state/GameCore.ts`:
1. Cơ chế chiên ngập dầu chân thực:
   - Khi chọn cốt món chiên (Gà rán, Há cảo, Khoai tây múi) và bấm "Hạ Giỏ Chiên", giỏ lưới inox hạ xuống chảo dầu vàng óng đang nóng 180°C.
   - Ngay khi ngập dầu, kích hoạt chùm hạt bọt dầu li ti sủi tăm dày đặc quanh giỏ và thanh đo độ giòn tăng dần vào `Golden Zone (70% – 90%)`.
   - Người chơi phải bấm "Nâng Giỏ Vớt Ra" đúng vùng vàng giòn (nếu để quên quá `95%` món bị sẫm màu quá lửa, nhưng nếu nâng cấp *Bộ Hẹn Giờ Nhiệt Tự Động* ở cửa hàng thì giỏ sẽ tự nảy lên ở `82%`!).
2. Thao tác áo sốt / lắc bột gia vị sau khi vớt:
   - Cho phép phủ Sốt chua ngọt bóng đỏ, Lắc bột phô mai hoàng kim hoặc Muối ớt tỏi kèm hiệu ứng hạt gia vị bung nhẹ trước khi đưa lên Khay Phục Vụ.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

### Prompt 2.4 — Trạm 4 (Mở Cấp 12) & Khay Gỗ Combo: Pha Nước Hai Tầng Ombre & Cần Dập Nắp Cơ Học

```text
Đọc AGENTS.md và nâng cấp Trạm 4 (`drink`) cùng hệ thống **Khay Gỗ Phục Vụ Combo**:
1. Quy trình pha chế đồ uống mát lạnh 4 bước có phản hồi thị giác sắc nét:
   - Bước 1: Xúc đá viên thả vào ly trong suốt (các viên đá nảy nhẹ lấp lánh dưới ánh đèn vàng).
   - Bước 2: Rót nền trà/soda với hiệu ứng dâng mực chất lỏng chuyển màu 2 tầng Ombre rõ nét (cam đào hoàng hôn, sữa tươi vân đường đen, xanh tím việt quất bạc hà, vàng mật ong quất xanh) và giọt sương lạnh đọng ngoài thành ly.
   - Bước 3: Thả topping nổi/chìm đúng tỷ trọng (trân châu đen nằm đáy ly, đào miếng vàng và thạch dừa lơ lửng).
   - Bước 4: Kéo cần máy dập nắp ly — dập xuống kêu "cạch" dứt khoát, niêm kín miệng ly và sẵn sàng đặt lên khay.
2. Nâng cấp **Khay Gỗ Phục Vụ Combo** (hiển thị cố định phía dưới quầy, chứa tối đa 4 món):
   - Hiển thị trực quan hình thu nhỏ sắc nét của từng món đang nằm trên khay, cho phép chạm vào từng món trên khay để bỏ bớt nếu làm nhầm, và có huy hiệu báo sáng `"ĐỦ MÓN KHÁCH GỌI — GIAO NGAY!"` ngay khi tổ hợp trên khay khớp phiếu order của khách hiện tại.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

## PHA 3 — KINH TẾ HỌC CẤP 1–15, NÂNG CẤP DECOR QUÁN, SỔ KÝ ỨC KHÁCH QUEN & ÂM THANH ASMR

### Prompt 3.1 — Cân Bằng Kinh Tế Học Cấp 1–15, Cửa Hàng Nâng Cấp Không Gian & Sổ Ký Ức Khách Quen

```text
Đọc AGENTS.md, `src/data/DecorUpgradesConfig.ts` và `src/data/CustomersStoryConfig.ts` để hoàn thiện vòng lặp giữ chân dài ngày:
1. Kiểm tra đường cong kinh nghiệm (XP) và giá tiền từ Cấp 1 đến Cấp 15:
   - Đảm bảo người chơi mở Trạm 2 (Cấp 4) sau khoảng 2–3 ca đêm, mở Trạm 3 (Cấp 8) sau khoảng 6–7 ca đêm, và mở Trạm 4 (Cấp 12) sau khoảng 10–12 ca đêm với nhịp thưởng tiến bộ mượt, không bị kẹt tiền (paywall).
2. Cửa hàng Nâng cấp Không gian & Thiết bị bếp:
   - Mỗi món Decor mua xong (Đèn lồng lụa Hội An, Rèm Noren thêu tay, Chú mèo tam thể ngủ gật, Đài Radio Lo-fi cổ điển, Chậu Bonsai tùng la hán, Bảng hiệu Neon hẻm đêm, Quạt đồng cổ, Mèo thần tài vẫy tay) vừa hiển thị ngay trên Lớp 2 sân khấu, vừa cộng chỉ số thực tế (`+% Tiền Tip Hài Lòng` hoặc `+% Thời Gian Kiên Nhẫn Của Khách`).
   - Nâng cấp Thiết bị bếp (Nồi hầm giữ nhiệt nhanh, Vỉ than hồng ổn định mở rộng vùng Golden Zone, Giỏ chiên tự ngắt chống cháy).
3. Thêm bảng "Sổ Tay Khách Quen Hẻm Nhỏ":
   - Ghi lại số lần từng vị khách ghé quán, món tủ của họ và mở khóa dòng tâm sự mới khi đạt mốc thân thiết (3 lần, 8 lần phục vụ hoàn hảo).
4. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

### Prompt 3.2 — Tinh Chỉnh Bộ Âm Thanh ASMR Nấu Ăn & Nhạc Nền Lo-Fi Đêm Mưa (`Web Audio API`)

```text
Đọc AGENTS.md và nâng cấp `src/audio/ProceduralAsmrAudio.ts` (sử dụng thuần Web Audio API để dung lượng bằng 0 KB, không phụ thuộc tệp âm thanh ngoài):
1. Tạo lớp âm thanh môi trường êm dịu có nút bật/tắt riêng trên thanh HUD:
   - Tiếng mưa đêm rả rích ngoài hiên (Pink/Brown Noise qua bộ lọc Lowpass mềm) hòa cùng vòng hợp âm Lo-fi Electric Piano ấm áp âm lượng nhỏ, không gây chói tai khi chơi lâu.
2. Tinh chỉnh 7 hiệu ứng âm thanh ASMR đặc trưng cho thao tác bếp:
   - Tiếng múc và rót nước hầm ấm áp vào tô gốm.
   - Tiếng xèo xèo (`sizzle` lọc Bandpass biến thiên) khi đặt xiên thịt lên vỉ than hồng và tiếng phết sốt.
   - Tiếng bọt dầu sôi giòn lách tách khi hạ giỏ chiên ở Trạm 3.
   - Tiếng xúc đá viên chạm thành ly lanh canh và tiếng "cạch" cơ học khi dập nắp ly ở Trạm 4.
   - Tiếng chuông gỗ gọi món khi khách vén rèm vào quán và tiếng đồng xu ngân vang khi thu tiền + tiền Tip.
3. Bắt buộc tự động `AudioContext.suspend()` khi tab trình duyệt bị ẩn (`document.hidden`) và khôi phục mượt khi người chơi quay lại tab (yêu cầu bắt buộc để vượt chuẩn kiểm duyệt của Poki & CrazyGames).
4. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

## PHA 4 — KẾT NỐI BỘ 55 ẢNH `.WEBP` BÁN TẢ THỰC & TỐI ƯU HIỆU NĂNG MOBILE 60 FPS

### Prompt 4.1 — Nâng Cấp Pipeline Nạp 55 Ảnh `.webp` Phân Lớp Kèm Bóng Đổ Mềm & Lớp Phủ Ánh Sáng

```text
Đọc AGENTS.md, `ASSET_PIPELINE_55_WEBP_PROMPTS.md` và `src/data/AssetManifest.ts`:
1. Hoàn thiện bộ nạp ảnh bất đồng bộ (`AssetLoader`) cho toàn bộ 55 đường dẫn `.webp` trong `public/assets/` (`environment/`, `customers/`, `ingredients/`):
   - Có thanh tiến trình nạp siêu nhanh ở màn hình vào quán và cơ chế Fallback an toàn tuyệt đối: nếu một tệp `.webp` đang được người phát triển thay mới hoặc chạy từ bản HTML đơn lẻ `file://`, engine tự động kết xuất bằng hàm vẽ Canvas phân lớp bán tả thực tương ứng mà không văng lỗi hay giật khung hình.
2. Khi vẽ các lớp ảnh `.webp` nguyên liệu và khách hàng lên `DioramaStage`:
   - Tự động vẽ lớp bóng đổ tiếp xúc mềm (`Contact Drop Shadow`) dưới đáy tô/vỉ/đĩa/ly và lớp ánh sáng hắt ấm (`Warm Rim/Glow Tint`) để các tệp ảnh `.webp` mới thay vào luôn hòa quyện tự nhiên 100% với ánh đèn `2700K` của mặt quầy gỗ.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py` xác nhận khớp 1-1 cả 55 tệp trong Manifest.
```

### Prompt 4.2 — Kiểm Toán Trải Nghiệm Mobile 1 Ngón Tay, Màn Hình Nhỏ & Độ Mượt 60 FPS

```text
Đọc AGENTS.md và thực hiện kiểm toán toàn diện giao diện trên kích thước màn hình điện thoại nhỏ (`360x800`, `390x844` dọc và `800x360` ngang):
1. Đảm bảo không có bất kỳ nút bấm, thẻ nguyên liệu hay nút đóng cửa hàng nào nhỏ hơn `44x44px` hoặc bị tràn khuất dưới thanh điều hướng trình duyệt di động (`env(safe-area-inset-bottom)` + `100dvh`).
2. Chống kẹt thao tác cảm ứng:
   - Bắt sự kiện `pointercancel` và `blur` để tự nhả mọi trạng thái giữ nút.
   - Tắt chọn văn bản ngoài ý muốn (`user-select: none`, `-webkit-touch-callout: none`) trên vùng chơi game để người chơi chạm nhanh liên tục vào nguyên liệu không bị bật menu copy của điện thoại.
3. Tối ưu vẽ Canvas theo `devicePixelRatio` được kẹp trần hợp lý (`Math.min(window.devicePixelRatio || 1, 2)`) giúp hình ảnh sắc nét Retina trên iPhone/Android đời mới mà không làm quá tải GPU.
4. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

## PHA 5 — CHUẨN HÓA PHÁT HÀNH CỔNG WEB (POKI / CRAZYGAMES) & BỌC APP (CAPACITOR iOS/ANDROID)

### Prompt 5.1 — Hoàn Thiện Hồ Sơ Phát Hành Web Game (Poki, CrazyGames, PWA Offline)

```text
Đọc AGENTS.md, `vite.config.ts`, `public/manifest.webmanifest` và `src/platform/PlatformBridge.ts`:
1. Kiểm tra toàn bộ tiêu chuẩn xét duyệt kỹ thuật của cổng Poki & CrazyGames:
   - Không khóa chuột cứng, không gọi mạng ngoài trái phép, đường dẫn tài nguyên dùng tương đối `./` để chạy được trong mọi thư mục con iframe.
   - Tự động gọi `gameplayStop()` khi người chơi mở bảng Cửa Hàng Nâng Cấp hoặc bảng Tổng Kết Ca Đêm, và gọi `gameplayStart()` khi bắt đầu phục vụ khách.
   - Nút "Xem Quảng Cáo Thưởng Nhận x2 Doanh Thu Cuối Ca" chỉ hiển thị nhẹ nhàng ở bảng Tổng Kết Ca Đêm (không bao giờ cắt ngang lúc người chơi đang nấu ăn!).
2. Đảm bảo `manifest.webmanifest` đầy đủ cấu hình màu nền tối ấm `#120d0a`, chế độ `standalone` để người chơi trên điện thoại có thể bấm "Thêm vào màn hình chính" mở toàn màn hình như App thật.
3. Chạy `python3 tools/build_standalone_mvp.py` và `python3 tools/verify_project.py`.
```

### Prompt 5.2 — Kiểm Định Bảo Mật Cuối Cùng & Sẵn Sàng Bọc App Di Động Bằng Capacitor

```text
Đọc AGENTS.md, `capacitor.config.ts`, `package.json` và thực hiện vòng kiểm định phát hành LIVE cuối cùng:
1. Kiểm tra cấu hình `capacitor.config.ts` (`webDir: "dist"`, `appId: "com.midnightalley.bistro"`, cấu hình StatusBar tối đồng màu quán đêm) để sẵn sàng chạy `npm run build && npx cap sync` xuất thẳng dự án Xcode (iOS) và Android Studio (Android).
2. Trong chế độ sản phẩm LIVE (`DEV_SANDBOX_ENABLED` có thể tắt bằng 1 cờ cấu hình trong `src/data/DecorUpgradesConfig.ts` khi xuất bản chính thức), ẩn nút mở khóa nhanh cấp độ thử nghiệm để bảo toàn trải nghiệm cày cuốc chuẩn của người chơi thật.
3. Chạy toàn bộ chuỗi kiểm thử tự động `python3 tools/build_standalone_mvp.py && python3 tools/verify_project.py`, đảm bảo 0 cảnh báo, 0 lỗi cú pháp và 100% bài test giả lập 1.500 đơn hàng vượt qua hoàn hảo.
```

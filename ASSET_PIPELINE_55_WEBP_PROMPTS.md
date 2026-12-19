# QUY TRÌNH TẠO BỘ 55 ẢNH `.WEBP` BÁN TẢ THỰC ĐỒNG BỘ 100% — TIỆM ĂN ĐÊM HẺM NHỎ

Dự án đi kèm sẵn **55 tệp `.webp` tách nền mẫu** trong `public/assets/` (được sinh tự động qua `tools/generate_starter_webp_assets.py`) cùng bộ kết xuất Canvas phân lớp để bạn chơi và lập trình ngay lập tức. Khi bạn muốn nâng cấp đồ họa lên mức **Bán tả thực chi tiết cao 95% (phong cách ẩm thực anime điện ảnh kiểu Makoto Shinkai / Ghibli ấm áp)**, chỉ cần tạo và ghi đè đúng tên tệp theo bảng dưới đây — game sẽ tự động nạp mà không cần sửa một dòng code nào.

## 1. Khóa Phong Cách Chung (`Master Style Prefix` — Gắn Đầu Mọi Câu Lệnh Tạo Ảnh)

Để cả 55 bức ảnh nhìn như do cùng một họa sĩ vẽ trong cùng một căn bếp, hãy **luôn gắn đoạn khóa phong cách cố định này** vào đầu mỗi câu lệnh tạo ảnh (Midjourney / Imagen / Flux / Nano Banana):

- **Khóa cho Nguyên Liệu & Món Ăn (35 tệp — Góc nhìn 45 độ từ trên xuống, ánh đèn bếp vàng ấm 2700K)**:
  > `Semi-realistic cinematic anime food illustration in the style of Makoto Shinkai, 45-degree top-down isometric kitchen counter angle, warm 2700K tungsten lantern lighting, glossy appetizing textures, rich specular highlights, crisp clean edges, isolated single object on pure solid flat white background for clean alpha cutout, no text, no watermark -- subject:`

- **Khóa cho Khách Hàng (8 tệp — Góc ngang ngực trở lên đối diện quầy, ánh sáng ấm hắt từ dưới bếp lên)**:
  > `Semi-realistic warm anime portrait illustration, chest-up front view facing a wooden street-food counter at night, warm 2700K amber lantern light from front-below and cool rainy blue rim light on shoulders, expressive eyes, cozy atmosphere, isolated character on pure solid flat neutral background for clean alpha cutout, no text, no watermark -- subject:`

- **Khóa cho Không Gian & Đồ Trang Trí Quán (12 tệp — Sân khấu 2.5D Diorama)**:
  > `Semi-realistic cinematic night street-food diorama asset, rich wood grain and warm paper lantern glow against rainy night mood, clean edges, no text, no watermark -- subject:`

## 2. Danh Mục Đầy Đủ 55 Tệp `.webp` Khớp 1-1 Với `src/data/AssetManifest.ts`

### A. Không Gian 3 Lớp & Trang Trí Quán (`public/assets/environment/` — 12 tệp)

| STT | Đường dẫn tệp trong `public/assets/` | Kích thước chuẩn | Nội dung câu lệnh (`-- subject:`) |
| :-- | :--- | :--- | :--- |
| 01 | `environment/bg_rainy_alley.webp` | `1280x720` | `blurred bokeh rainy Asian night alley background, wet cobblestones reflecting cool indigo and distant soft neon lights, atmospheric depth of field` |
| 02 | `environment/mid_wooden_stall.webp` | `1280x720` | `cozy wooden night street-food stall frame with warm timber beams, open front window looking out to alley, transparent center window` |
| 03 | `environment/fg_wood_counter.webp` | `1280x320` | `close-up polished warm cedar wood kitchen counter surface seen at 45-degree angle, subtle warm firelight reflection` |
| 04 | `environment/decor_lantern_silk.webp` | `256x256` | `glowing warm red-amber traditional silk lantern with golden tassel` |
| 05 | `environment/decor_noren_curtain.webp` | `512x192` | `indigo fabric noren shop curtain hanging from wooden rod with subtle wave pattern` |
| 06 | `environment/decor_calico_cat.webp` | `256x256` | `cute sleeping calico cat curled up peacefully on a small wooden cushion` |
| 07 | `environment/decor_lofi_radio.webp` | `256x256` | `vintage warm wooden tabletop tube radio with glowing amber dial` |
| 08 | `environment/decor_bonsai_pine.webp` | `256x256` | `miniature green pine bonsai tree in a glazed ceramic pot` |
| 09 | `environment/decor_spice_shelf.webp` | `320x256` | `wooden wall shelf holding glass jars of chili oil, sesame seeds, pickled garlic, and ceramic bowls` |
| 10 | `environment/decor_brass_fan.webp` | `256x256` | `retro small brass desk fan with warm metallic sheen` |
| 11 | `environment/decor_lucky_cat.webp` | `256x256` | `ceramic waving lucky maneki-neko figurine with red collar and golden bell` |
| 12 | `environment/prop_combo_tray.webp` | `512x220` | `handcrafted warm bamboo serving tray with slightly raised edges` |

### B. Khách Hàng Bán Tả Thực (`public/assets/customers/` — 8 tệp)

| STT | Đường dẫn tệp trong `public/assets/` | Kích thước chuẩn | Nội dung câu lệnh (`-- subject:`) |
| :-- | :--- | :--- | :--- |
| 13 | `customers/cust_guard_minh.webp` | `384x448` | `kind middle-aged night security guard in dark navy jacket with raindrops on shoulders, gentle tired smile` |
| 14 | `customers/cust_student_linh.webp` | `384x448` | `young art university student wearing oversized beige cardigan and sketchbook tote strap, warm curious eyes` |
| 15 | `customers/cust_driver_tuan.webp` | `384x448` | `friendly young delivery rider holding folded raincoat, cheerful hungry expression` |
| 16 | `customers/cust_musician_khoa.webp` | `384x448` | `indie guitarist in dark turtleneck and silver glasses with guitar case strap on back, calm poetic vibe` |
| 17 | `customers/cust_grandma_sau.webp` | `384x448` | `warm-hearted elderly neighborhood grandmother in knitted shawl holding a folded umbrella, gentle smile` |
| 18 | `customers/cust_office_ha.webp` | `384x448` | `young office woman after late overtime in trench coat, relieved expression smelling warm soup` |
| 19 | `customers/cust_chef_kenji.webp` | `384x448` | `seasoned culinary critic in charcoal coat and scarf, attentive discerning gaze` |
| 20 | `customers/cust_streamer_miu.webp` | `384x448` | `energetic food vlogger girl in cozy pastel hoodie with cat-ear headphones around neck, excited sparkle in eyes` |

### C. Nguyên Liệu Phân Lớp Cho 4 Trạm Bếp (`public/assets/ingredients/` — 35 tệp)

| STT | Đường dẫn tệp trong `public/assets/` | Trạm | Kích thước | Nội dung câu lệnh (`-- subject:`) |
| :-- | :--- | :--- | :--- | :--- |
| 21 | `ingredients/noodle_bowl_ceramic.webp` | Trạm 1 | `320x320` | `empty handcrafted dark ceramic ramen pho bowl with warm glaze rim` |
| 22 | `ingredients/noodle_base_ramen.webp` | Trạm 1 | `280x280` | `nest of glossy wavy golden alkaline ramen noodles folded inside bowl shape` |
| 23 | `ingredients/noodle_base_pho.webp` | Trạm 1 | `280x280` | `nest of silky flat white fresh rice pho noodles folded neatly` |
| 24 | `ingredients/noodle_base_glass.webp` | Trạm 1 | `280x280` | `nest of translucent golden mung bean glass noodles` |
| 25 | `ingredients/broth_bone_clear.webp` | Trạm 1 | `290x290` | `golden clear slow-simmered bone broth surface with tiny glistening savory oil droplets` |
| 26 | `ingredients/broth_spicy_red.webp` | Trạm 1 | `290x290` | `rich glowing crimson Sichuan spicy chili broth surface with chili oil sheen` |
| 27 | `ingredients/broth_miso_cream.webp` | Trạm 1 | `290x290` | `velvety creamy amber-ivory tonkotsu miso broth surface` |
| 28 | `ingredients/top_chashu_pork.webp` | Trạm 1 | `180x180` | `three slices of seared caramelized chashu pork belly with tender marbling` |
| 29 | `ingredients/top_soft_egg.webp` | Trạm 1 | `160x160` | `halved marinated soft-boiled ajitama egg with glossy jammy orange yolk` |
| 30 | `ingredients/top_red_shrimp.webp` | Trạm 1 | `160x160` | `two plump peeled cooked tiger shrimp with bright coral-orange gloss` |
| 31 | `ingredients/top_scallion_herbs.webp` | Trạm 1 | `180x180` | `fresh chopped green scallions and cilantro leaves garnish cluster` |
| 32 | `ingredients/grill_grate_charcoal.webp` | Trạm 2 | `360x260` | `cast-iron yakitori grill grate glowing with red-hot charcoal embers underneath` |
| 33 | `ingredients/grill_pork_skewer.webp` | Trạm 2 | `240x140` | `bamboo skewer of juicy grilled pork chunks with lightly charred edges` |
| 34 | `ingredients/grill_beef_mushroom.webp` | Trạm 2 | `240x140` | `bamboo skewer of seared beef rolls wrapped around enoki mushrooms` |
| 35 | `ingredients/grill_garlic_bread.webp` | Trạm 2 | `240x150` | `crispy toasted Vietnamese baguette half brushed with golden butter` |
| 36 | `ingredients/glaze_honey_smoke.webp` | Trạm 2 | `240x140` | `translucent glossy amber honey-soy glaze drizzle overlay` |
| 37 | `ingredients/glaze_spicy_gochu.webp` | Trạm 2 | `240x140` | `glossy ruby spicy chili BBQ sauce glaze overlay` |
| 38 | `ingredients/glaze_garlic_herb.webp` | Trạm 2 | `240x140` | `melted golden garlic herb butter glaze overlay with tiny parsley flecks` |
| 39 | `ingredients/top_toasted_sesame.webp` | Trạm 2 | `200x120` | `sprinkle of toasted golden white sesame seeds` |
| 40 | `ingredients/fryer_oil_vat.webp` | Trạm 3 | `340x260` | `stainless steel countertop deep fryer filled with shimmering golden hot cooking oil` |
| 41 | `ingredients/fry_crispy_chicken.webp` | Trạm 3 | `240x200` | `portion of extra-crispy golden fried chicken bites on serving dish` |
| 42 | `ingredients/fry_golden_gyoza.webp` | Trạm 3 | `240x200` | `five crispy golden-brown fried gyoza dumplings arranged neatly` |
| 43 | `ingredients/fry_potato_wedges.webp` | Trạm 3 | `240x200` | `pile of crispy golden seasoned potato wedges` |
| 44 | `ingredients/coat_sweet_chili.webp` | Trạm 3 | `220x180` | `glossy sweet-and-sour red chili glaze drizzle over fried snack` |
| 45 | `ingredients/coat_cheese_powder.webp` | Trạm 3 | `220x180` | `rich cheddar cheese seasoning powder dusting` |
| 46 | `ingredients/coat_garlic_chili_salt.webp` | Trạm 3 | `220x180` | `crispy fried garlic bits and chili flakes seasoning sprinkle` |
| 47 | `ingredients/drink_clear_cup.webp` | Trạm 4 | `220x320` | `crystal-clear tall takeaway beverage cup with condensation droplets` |
| 48 | `ingredients/drink_ice_cubes.webp` | Trạm 4 | `180x220` | `sparkling translucent square ice cubes inside a cup` |
| 49 | `ingredients/liquid_peach_tea.webp` | Trạm 4 | `200x280` | `glowing sunset-amber peach lemongrass iced tea ombre liquid layer` |
| 50 | `ingredients/liquid_brown_sugar_milk.webp` | Trạm 4 | `200x280` | `creamy milk tea with caramelized tiger-stripe brown sugar swirls` |
| 51 | `ingredients/liquid_berry_mint_soda.webp` | Trạm 4 | `200x280` | `sparkling two-tone blueberry violet to mint cyan ombre soda with tiny bubbles` |
| 52 | `ingredients/liquid_kumquat_honey.webp` | Trạm 4 | `200x280` | `bright golden honey kumquat iced tea liquid with fresh citrus glow` |
| 53 | `ingredients/dtop_peach_slices.webp` | Trạm 4 | `160x140` | `juicy golden-orange peach slices floating in drink` |
| 54 | `ingredients/dtop_boba_pearls.webp` | Trạm 4 | `170x120` | `glossy dark brown tapioca boba pearls settled at cup bottom` |
| 55 | `ingredients/drink_sealed_lid.webp` | Trạm 4 | `220x110` | `sealed transparent dome/film cup lid with warm straw ready to serve` |

## 3. Quy Trình Tách Nền & Nén Nhẹ Chuẩn Web-First (< 50 KB / ảnh)

Sau khi sinh ảnh PNG gốc, bạn có thể yêu cầu Anti IDE chạy một lệnh Python Pillow tự động tách nền trắng sang Alpha mềm và nén sang `.webp` chất lượng `86`:
- Toàn bộ 55 ảnh `.webp` ở đúng kích thước bảng trên chỉ nặng tổng cộng **1.6 MB – 2.4 MB**, tải tức thì trong 1.5 giây trên mạng 4G điện thoại!

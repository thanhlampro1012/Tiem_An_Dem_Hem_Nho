import type { LanguageId } from '../types/game.ts';

export type I18nKey =
  | 'hud_lock_mouse'
  | 'hud_unlock_mouse'
  | 'hud_overview'
  | 'hud_first_person'
  | 'hud_guide'
  | 'hud_shop'
  | 'hud_menu'
  | 'hud_ambience_on'
  | 'hud_ambience_off'
  | 'hud_asmr_on'
  | 'hud_asmr_off'
  | 'hud_sandbox_on'
  | 'hud_sandbox_off'
  | 'hud_end_endless'
  | 'hud_dash'
  | 'hud_recipe'
  | 'hud_serve'
  | 'hud_toss'
  | 'hud_held_empty'
  | 'hud_close'
  | 'shop_title'
  | 'shop_perf_heading'
  | 'shop_upgrades_heading'
  | 'shop_catalog_heading'
  | 'shop_memories_heading'
  | 'shop_reset_btn'
  | 'shop_preset_high'
  | 'shop_preset_balanced'
  | 'shop_preset_low'
  | 'radio_rain_night'
  | 'radio_old_street'
  | 'radio_acoustic_wood'
  | 'theme_warm_alley'
  | 'theme_crimson_festival'
  | 'theme_indigo_rain'
  | 'endless_on'
  | 'endless_off'
  | 'lang_label'
  | 'guide_title'
  | 'guide_back'
  | 'shift_title'
  | 'shift_share'
  | 'shift_double'
  | 'shift_next'
  | 'onboard_step_1'
  | 'onboard_step_2'
  | 'onboard_step_3'
  | 'special_prefix'
  | 'export_save'
  | 'import_save'
  | 'helper_title'
  | 'helper_desc'
  | 'helper_locked'
  | 'helper_max'
  | 'chef_mode_on'
  | 'chef_mode_off'
  | 'feast_title'
  | 'feast_desc'
  | 'feast_active'
  | 'feast_locked';

const VI_DICT: Record<I18nKey, string> = {
  hud_lock_mouse: 'Khóa chuột',
  hud_unlock_mouse: 'Thả chuột',
  hud_overview: 'Toàn Cảnh',
  hud_first_person: 'Nhập Vai',
  hud_guide: 'Sổ tay',
  hud_shop: 'Quán & Cài đặt',
  hud_menu: 'Menu',
  hud_ambience_on: 'Mưa: Bật',
  hud_ambience_off: 'Mưa: Tắt',
  hud_asmr_on: 'ASMR: Bật',
  hud_asmr_off: 'ASMR: Tắt',
  hud_sandbox_on: '4 Trạm: Bật',
  hud_sandbox_off: 'Thử 4 Trạm',
  hud_end_endless: 'Chốt ca vô tận',
  hud_dash: 'Lướt',
  hud_recipe: 'Chọn món',
  hud_serve: 'Giao món',
  hud_toss: 'Bỏ món',
  hud_held_empty: 'Trên tay: Trống',
  hud_close: 'Đóng',
  shop_title: 'Tiệm và cài đặt',
  shop_perf_heading: 'Hiệu Năng Máy Yếu & Trải Nghiệm',
  shop_upgrades_heading: 'Nâng Cấp Không Gian 3D & Thiết Bị Bếp',
  shop_catalog_heading: 'Sổ Thực Đơn 4 Trạm (55 ảnh nguyên liệu)',
  shop_memories_heading: 'Sổ Ký Ức Khách Quen Hẻm Nhỏ',
  shop_reset_btn: 'Đặt Lại Tiến Trình Quán',
  shop_preset_high: 'Đẹp (60 FPS)',
  shop_preset_balanced: 'Cân bằng (60 FPS)',
  shop_preset_low: 'Tiết kiệm pin (30 FPS)',
  radio_rain_night: 'Radio: Mưa Khuya',
  radio_old_street: 'Radio: Phố Cũ',
  radio_acoustic_wood: 'Radio: Đàn Gỗ',
  theme_warm_alley: 'Chủ đề: Hẻm Ấm',
  theme_crimson_festival: 'Chủ đề: Hoa Đăng',
  theme_indigo_rain: 'Chủ đề: Mưa Chàm',
  endless_on: 'Thâu đêm vô tận: Bật',
  endless_off: 'Thâu đêm vô tận: Tắt',
  lang_label: 'Ngôn ngữ: VI',
  guide_title: 'Sổ tay chủ quán',
  guide_back: 'Về quán',
  shift_title: 'Khép Cửa Quán Đêm Mưa',
  shift_share: 'Chia Sẻ Thành Tích',
  shift_double: 'Thưởng Nhân Đôi Ca Đêm',
  shift_next: 'Mở Cửa Ca Đêm Tiếp Theo',
  onboard_step_1: 'Bước 1/3: Nhấn phiếu đơn bên trái hoặc bếp Mì để tự đi và nấu 1 chạm.',
  onboard_step_2: 'Bước 2/3: Đi sát bàn khách đang chờ — đầu bếp sẽ tự giao món nóng!',
  onboard_step_3: 'Bước 3/3: Đợi khách ăn xong rồi đi ngang qua bàn để tự thu xu & dọn nhé!',
  special_prefix: 'Món tủ +30%',
  export_save: 'Xuất mã',
  import_save: 'Nhập mã',
  helper_title: 'Bé Phụ Bếp 3D',
  helper_desc: 'Tăng tốc chạy & lau bàn, từ Cấp 2 tự thưởng thêm Xu mỗi bàn dọn sạch.',
  helper_locked: 'Mở ở Cấp 6 (hoặc 3 Decor)',
  helper_max: 'Đã tối đa Cấp 3',
  chef_mode_on: 'Đầu bếp thật: Bật (+15% Xu)',
  chef_mode_off: 'Đầu bếp thật: Tắt (Tự chọn)',
  feast_title: 'Tiệc Tri Ân Hẻm Đêm',
  feast_desc: 'Chi 350 Xu mở tiệc ca đêm này: +20% kiên nhẫn khách & +25% XP.',
  feast_active: 'Đang mở tiệc đêm nay',
  feast_locked: 'Mở ở Cấp 8 (hoặc 4 Decor)'
};

const EN_DICT: Record<I18nKey, string> = {
  hud_lock_mouse: 'Lock Mouse',
  hud_unlock_mouse: 'Unlock Mouse',
  hud_overview: 'Overview',
  hud_first_person: 'First-Person',
  hud_guide: 'Guide',
  hud_shop: 'Shop & Settings',
  hud_menu: 'Menu',
  hud_ambience_on: 'Rain: On',
  hud_ambience_off: 'Rain: Off',
  hud_asmr_on: 'ASMR: On',
  hud_asmr_off: 'ASMR: Off',
  hud_sandbox_on: '4 Stations: On',
  hud_sandbox_off: 'Try 4 Stations',
  hud_end_endless: 'Finish Endless',
  hud_dash: 'Dash',
  hud_recipe: 'Recipe',
  hud_serve: 'Serve',
  hud_toss: 'Toss',
  hud_held_empty: 'Hands: Empty',
  hud_close: 'Close',
  shop_title: 'Bistro & Settings',
  shop_perf_heading: 'Performance & Comfort',
  shop_upgrades_heading: '3D Decor & Kitchen Upgrades',
  shop_catalog_heading: '4-Station Recipe Book (Ingredient Gallery)',
  shop_memories_heading: 'Regulars Memory Book',
  shop_reset_btn: 'Reset Bistro Progress',
  shop_preset_high: 'High (60 FPS)',
  shop_preset_balanced: 'Balanced (60 FPS)',
  shop_preset_low: 'Battery Saver (30 FPS)',
  radio_rain_night: 'Radio: Rainy Night',
  radio_old_street: 'Radio: Old Street',
  radio_acoustic_wood: 'Radio: Acoustic',
  theme_warm_alley: 'Theme: Warm Alley',
  theme_crimson_festival: 'Theme: Lantern Red',
  theme_indigo_rain: 'Theme: Indigo Rain',
  endless_on: 'Endless Rush: On',
  endless_off: 'Endless Rush: Off',
  lang_label: 'Language: EN',
  guide_title: 'Bistro Handbook',
  guide_back: 'Back to Bistro',
  shift_title: 'Closing the Rainy Bistro',
  shift_share: 'Share Summary',
  shift_double: 'Double Shift Bonus',
  shift_next: 'Open Next Night Shift',
  onboard_step_1: 'Step 1/3: Click an order ticket or the Noodle pot to auto-walk & cook in 1 tap.',
  onboard_step_2: 'Step 2/3: Walk near the waiting table — your chef auto-serves the hot dish!',
  onboard_step_3: 'Step 3/3: Once the guest finishes, walk past the table to auto-collect & clean!',
  special_prefix: 'Special +30%',
  export_save: 'Export',
  import_save: 'Import',
  helper_title: '3D Busser Helper',
  helper_desc: 'Boosts walk & cleanup speed. Lv.2+ grants bonus coins per cleaned table.',
  helper_locked: 'Unlocks at Lv.6 (or 3 Decor)',
  helper_max: 'Maxed at Lv.3',
  chef_mode_on: 'Chef Mode: On (+15% Coins)',
  chef_mode_off: 'Chef Mode: Off (Auto-Pick)',
  feast_title: 'Alley Gratitude Feast',
  feast_desc: 'Spend 350 Coins tonight: +20% guest patience & +25% XP.',
  feast_active: 'Feast Active Tonight',
  feast_locked: 'Unlocks at Lv.8 (or 4 Decor)'
};

export function getAllI18nKeys(): readonly I18nKey[] {
  return Object.keys(VI_DICT) as I18nKey[];
}

export function t(lang: LanguageId, key: I18nKey): string {
  const dict = lang === 'en' ? EN_DICT : VI_DICT;
  return dict[key] ?? VI_DICT[key];
}

export function applyStaticDomLanguage(lang: LanguageId): void {
  if (typeof document === 'undefined') return;
  if (document.documentElement) {
    document.documentElement.lang = lang;
  }
  const setText = (id: string, key: I18nKey): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(lang, key);
  };
  const setSpanText = (id: string, key: I18nKey): void => {
    const el = document.getElementById(id);
    const sp = el?.querySelector?.('span');
    if (sp) sp.textContent = t(lang, key);
    else if (el) el.textContent = t(lang, key);
  };

  setSpanText('btn-open-guide', 'hud_guide');
  setSpanText('btn-open-shop', 'hud_shop');
  setText('btn-dash', 'hud_dash');
  setText('btn-recipe', 'hud_recipe');
  setText('btn-deliver', 'hud_serve');
  setText('btn-toss-dish', 'hud_toss');
  setText('btn-end-endless', 'hud_end_endless');
  setText('btn-close-shop', 'hud_close');
  setText('btn-close-guide', 'hud_close');
  setText('btn-preset-high', 'shop_preset_high');
  setText('btn-preset-balanced', 'shop_preset_balanced');
  setText('btn-preset-low', 'shop_preset_low');
  setText('btn-export-save', 'export_save');
  setText('btn-import-save', 'import_save');
  setText('shop-upgrades-heading', 'shop_upgrades_heading');
  setText('menu-catalog-heading', 'shop_catalog_heading');
  setText('btn-guide-start', 'guide_back');
  setText('btn-share-shift', 'shift_share');
  setText('btn-next-night', 'shift_next');
  setText('btn-reset-save', 'shop_reset_btn');
  setText('btn-toggle-lang', 'lang_label');

  const shopTitle = document.querySelector?.('#shop-modal .modal-title');
  if (shopTitle) shopTitle.textContent = t(lang, 'shop_title');
  const guideTitle = document.querySelector?.('#guide-modal .modal-title');
  if (guideTitle) guideTitle.textContent = t(lang, 'guide_title');
  const shiftTitle = document.querySelector?.('#shift-summary-modal .modal-title');
  if (shiftTitle) shiftTitle.textContent = t(lang, 'shift_title');
  const menuSummary = document.querySelector?.('#game-menu > summary');
  if (menuSummary) menuSummary.textContent = t(lang, 'hud_menu');
}

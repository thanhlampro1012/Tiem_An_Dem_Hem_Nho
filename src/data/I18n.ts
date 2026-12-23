import type { LanguageId, NightQuestKind, StationId } from '../types/game.ts';

const VI_DICT = {
  hud_lock_mouse: 'Khóa chuột để nhìn quanh',
  hud_unlock_mouse: 'Thả chuột',
  hud_overview: 'Nhìn cả quán',
  hud_first_person: 'Đứng vào bếp',
  hud_guide: 'Cách chơi',
  hud_shop: 'Sổ quán',
  hud_menu: 'Khác',
  hud_settings: 'Cài đặt',
  hud_photo: 'Chụp hình',
  hud_reset_cam: 'Về góc nhìn ban đầu',
  hud_ambience_on: 'Mưa và nhạc: Bật',
  hud_ambience_off: 'Mưa và nhạc: Tắt',
  hud_asmr_on: 'Âm thanh: Bật',
  hud_asmr_off: 'Âm thanh: Tắt',
  hud_sandbox_on: 'Mở đủ bốn bếp: Bật',
  hud_sandbox_off: 'Thử đủ bốn bếp',
  hud_end_endless: 'Đóng cửa, đi ngủ',
  hud_dash: 'Chạy',
  hud_recipe: 'Tự chọn món',
  hud_serve: 'Mang ra bàn',
  hud_toss: 'Bỏ món',
  hud_held_empty: 'Tay đang trống',
  hud_close: 'Đóng',
  shop_title: 'Sổ quán',
  shop_perf_heading: 'Hình ảnh',
  shop_play_heading: 'Cách chơi',
  shop_sound_heading: 'Âm thanh',
  shop_save_heading: 'Mang quán sang máy khác',
  shop_upgrades_heading: 'Sắm đồ cho quán',
  shop_catalog_heading: 'Thực đơn',
  shop_memories_heading: 'Khách quen',
  shop_diary_heading: 'Nhật ký',
  shop_reset_btn: 'Xóa hết, mở quán lại từ đầu',
  shop_preset_high: 'Đẹp nhất',
  shop_preset_balanced: 'Vừa phải',
  shop_preset_low: 'Máy yếu, đỡ pin',
  radio_rain_night: 'Nhạc: Mưa khuya',
  radio_old_street: 'Nhạc: Phố cũ',
  radio_acoustic_wood: 'Nhạc: Đàn gỗ',
  theme_warm_alley: 'Màu đèn: Vàng ấm',
  theme_crimson_festival: 'Màu đèn: Đỏ đêm rằm',
  theme_indigo_rain: 'Màu đèn: Xanh trời mưa',
  endless_on: 'Bán tới sáng: Bật',
  endless_off: 'Bán tới sáng: Tắt',
  lang_label: 'Tiếng Việt',
  guide_title: 'Cách chơi',
  guide_back: 'Hiểu rồi, vô bếp',
  shift_title: 'Nhật ký của quán',
  shift_share: 'Chép trang này',
  shift_double: 'Đếm lại tiền lẻ',
  shift_next: 'Đi ngủ',
  diary_note_label: 'Viết thêm một câu cho đêm nay',
  diary_note_placeholder: 'Hôm nay mình thấy…',
  diary_empty: 'Chưa có trang nào. Bán xong đêm đầu tiên là có.',
  diary_income: 'Thu',
  diary_tips: 'Trong đó tiền bo',
  onboard_step_1: 'Có khách rồi. Bấm vào phiếu ghi món để nấu.',
  onboard_step_2: 'Xong rồi. Mang tô lại bàn cho khách.',
  onboard_step_3: 'Khách ăn xong thì đi ngang bàn để dọn và lấy tiền.',
  special_prefix: 'Món bán chạy',
  export_save: 'Lấy mã',
  import_save: 'Dùng mã này',
  helper_title: 'Thuê đứa nhỏ phụ quán',
  helper_desc: 'Dọn bàn giùm bạn. Quen việc rồi thì chạy nhanh hơn và tự châm nước, thêm than.',
  helper_locked: 'Bậc 6, hoặc sắm 3 món',
  helper_max: 'Quen việc rồi',
  chef_mode_on: 'Tự nhớ công thức: Bật',
  chef_mode_off: 'Tự nhớ công thức: Tắt',
  feast_title: 'Đãi cả hẻm',
  feast_desc: 'Đêm nay khách vui, ngồi đợi lâu hơn, bạn lên tay nghề nhanh hơn.',
  feast_active: 'Đang đãi đêm nay',
  feast_locked: 'Bậc 8, hoặc sắm 4 món',
  shop_reset_confirm: 'Bấm lần nữa là xóa thật',
  shop_advanced_perf: 'Chỉnh từng thứ',
  shop_sfx_vol: 'Tiếng bếp',
  shop_amb_vol: 'Mưa và nhạc',
  shop_save_placeholder: 'Dán mã vào đây',
  shop_nav_diary: 'Nhật ký',
  shop_nav_memories: 'Khách quen',
  shop_nav_upgrades: 'Sắm đồ',
  shop_nav_catalog: 'Thực đơn',
  shop_nav_ach: 'Đã làm được',
  shop_nav_perf: 'Cài đặt',
  guide_quests_heading: 'Việc đêm nay',
  counter_exit: 'Rời bếp',
  photo_snap: 'Lưu hình',
  photo_exit: 'Thôi',
  recipe_title: 'Nấu món gì?',
  recipe_tickets_label: 'Phiếu đang chờ',
  recipe_start: 'Nấu',
  welcome_kb: 'Bấm vào phiếu để nấu, lại gần bàn để giao.',
  welcome_touch: 'Chạm vào phiếu để nấu, lại gần bàn để giao.',
  guide_1: 'Khách ngồi xuống là có phiếu kẹp ở phía trên. Bấm vào phiếu, bạn sẽ tự đi tới bếp và nấu.',
  guide_2: 'Mì và nước uống thì cứ để tự xong. Đồ nướng, đồ chiên phải canh lửa: nghe chuông là gắp ra.',
  guide_3: 'Cầm món lại gần bàn là đặt xuống. Khách ăn xong, đi ngang bàn để dọn và lấy tiền.',
  guide_4: 'Có khách ăn xong còn muốn ngồi lại nói chuyện. Lúc đó cả quán sẽ đợi bạn, không ai giục.',
  guide_5: 'Không thích vội thì vào Sổ quán, phần Cài đặt, bật Thong thả.',
  guide_shortcuts_title: 'Phím tắt',
  shutter_open: 'Kéo cửa lên',
  shutter_hint: 'Kéo lên, hoặc bấm Enter',
  shutter_day: 'Đêm',
  talk_leave: 'Để lần sau',
  talk_next: 'Nghe tiếp',
  talk_done: 'Quay lại bếp',
  keepsake_new: 'Trên kệ có thêm',
  regular_unknown: 'Chưa ghé lần nào.',
  regular_fav: 'Hay gọi'
};

export type I18nKey = keyof typeof VI_DICT;

const EN_DICT: Record<I18nKey, string> = {
  hud_lock_mouse: 'Lock mouse to look around',
  hud_unlock_mouse: 'Release mouse',
  hud_overview: 'See the whole shop',
  hud_first_person: 'Stand at the stove',
  hud_guide: 'How to play',
  hud_shop: 'Shop book',
  hud_menu: 'More',
  hud_settings: 'Settings',
  hud_photo: 'Take a photo',
  hud_reset_cam: 'Reset the view',
  hud_ambience_on: 'Rain and music: On',
  hud_ambience_off: 'Rain and music: Off',
  hud_asmr_on: 'Sound: On',
  hud_asmr_off: 'Sound: Off',
  hud_sandbox_on: 'All four stoves: On',
  hud_sandbox_off: 'Try all four stoves',
  hud_end_endless: 'Close up and sleep',
  hud_dash: 'Run',
  hud_recipe: 'Choose myself',
  hud_serve: 'Take it over',
  hud_toss: 'Throw away',
  hud_held_empty: 'Hands empty',
  hud_close: 'Close',
  shop_title: 'Shop book',
  shop_perf_heading: 'Graphics',
  shop_play_heading: 'Play style',
  shop_sound_heading: 'Sound',
  shop_save_heading: 'Move to another device',
  shop_upgrades_heading: 'Things to buy',
  shop_catalog_heading: 'Menu',
  shop_memories_heading: 'Regulars',
  shop_diary_heading: 'Diary',
  shop_reset_btn: 'Erase everything and start over',
  shop_preset_high: 'Best looking',
  shop_preset_balanced: 'Balanced',
  shop_preset_low: 'Older phone, saves battery',
  radio_rain_night: 'Music: Late rain',
  radio_old_street: 'Music: Old street',
  radio_acoustic_wood: 'Music: Wooden guitar',
  theme_warm_alley: 'Lights: Warm yellow',
  theme_crimson_festival: 'Lights: Lantern red',
  theme_indigo_rain: 'Lights: Rainy blue',
  endless_on: 'Open till morning: On',
  endless_off: 'Open till morning: Off',
  lang_label: 'English',
  guide_title: 'How to play',
  guide_back: 'Got it, back to the stove',
  shift_title: 'Shop diary',
  shift_share: 'Copy this page',
  shift_double: 'Count the change again',
  shift_next: 'Go to sleep',
  diary_note_label: 'Add a line of your own',
  diary_note_placeholder: 'Tonight I felt…',
  diary_empty: 'No pages yet. The first one comes after your first night.',
  diary_income: 'Income',
  diary_tips: 'Tips in that',
  onboard_step_1: 'You have a guest. Tap their order slip to cook it.',
  onboard_step_2: 'Done. Carry the bowl to the table.',
  onboard_step_3: 'When they finish, walk past the table to clear it and get paid.',
  special_prefix: 'Popular tonight',
  export_save: 'Get code',
  import_save: 'Use this code',
  helper_title: 'Hire a kid to help',
  helper_desc: 'Clears tables for you. With practice it moves faster and refills broth and coals.',
  helper_locked: 'Skill 6, or buy 3 things',
  helper_max: 'Fully trained',
  chef_mode_on: 'Cook from memory: On',
  chef_mode_off: 'Cook from memory: Off',
  feast_title: 'Treat the whole alley',
  feast_desc: 'Tonight guests are happier and wait longer, and you learn faster.',
  feast_active: 'On tonight',
  feast_locked: 'Skill 8, or buy 4 things',
  shop_reset_confirm: 'Tap again to really erase',
  shop_advanced_perf: 'Fine tuning',
  shop_sfx_vol: 'Kitchen sounds',
  shop_amb_vol: 'Rain and music',
  shop_save_placeholder: 'Paste a code here',
  shop_nav_diary: 'Diary',
  shop_nav_memories: 'Regulars',
  shop_nav_upgrades: 'Buy',
  shop_nav_catalog: 'Menu',
  shop_nav_ach: 'Done',
  shop_nav_perf: 'Settings',
  guide_quests_heading: 'For tonight',
  counter_exit: 'Step away',
  photo_snap: 'Save photo',
  photo_exit: 'Back',
  recipe_title: 'What to cook?',
  recipe_tickets_label: 'Waiting slips',
  recipe_start: 'Cook',
  welcome_kb: 'Click a slip to cook, walk up to a table to serve.',
  welcome_touch: 'Tap a slip to cook, walk up to a table to serve.',
  guide_1: 'When a guest sits down, a slip is clipped at the top. Tap it and you’ll walk over and cook.',
  guide_2: 'Noodles and drinks finish by themselves. The grill and the fryer need watching: when the bell rings, take it off.',
  guide_3: 'Carry a dish close to the table and it’s served. When they finish, walk past to clear up and get paid.',
  guide_4: 'Some guests want to stay and talk. While you do, the whole shop waits. Nobody will rush you.',
  guide_5: 'Don’t like rushing? Open the Shop book, go to Settings and turn on Easy pace.',
  guide_shortcuts_title: 'Keyboard',
  shutter_open: 'Pull the shutter up',
  shutter_hint: 'Drag up, or press Enter',
  shutter_day: 'Night',
  talk_leave: 'Another time',
  talk_next: 'Go on',
  talk_done: 'Back to the stove',
  keepsake_new: 'New on the shelf',
  regular_unknown: 'Hasn’t come by yet.',
  regular_fav: 'Usually orders'
};

const EN_INGREDIENTS: Record<string, string> = {
  "bowl": "Bowl",
  "ramen": "Ramen noodles",
  "pho": "Pho noodles",
  "glass": "Glass noodles",
  "bone_clear": "Clear broth",
  "spicy_red": "Spicy broth",
  "miso_cream": "Miso broth",
  "chashu_pork": "Sliced pork",
  "soft_egg": "Soft egg",
  "red_shrimp": "Shrimp",
  "scallion_herbs": "Scallions and herbs",
  "grate": "Charcoal grill",
  "pork_skewer": "Pork skewer",
  "beef_mushroom": "Beef and mushroom roll",
  "garlic_bread": "Grilled bread",
  "honey_smoke": "Honey glaze",
  "spicy_gochu": "Spicy glaze",
  "garlic_herb": "Garlic butter",
  "sesame": "Sesame",
  "vat": "Hot oil",
  "crispy_chicken": "Fried chicken",
  "golden_gyoza": "Dumplings",
  "potato_wedges": "Potato wedges",
  "sweet_chili": "Sweet chili sauce",
  "cheese_powder": "Cheese powder",
  "garlic_chili_salt": "Chili garlic salt",
  "cup": "Cup",
  "ice": "Ice",
  "peach_tea": "Peach tea",
  "brown_sugar_milk": "Brown sugar milk tea",
  "berry_mint_soda": "Blueberry soda",
  "kumquat_honey": "Honey kumquat tea",
  "peach_slices": "Peach slices",
  "boba_pearls": "Tapioca pearls",
  "coconut_jelly": "Coconut jelly",
  "lid": "Lid"
};

const EN_DECOR: Record<string, { name: string; desc: string }> = {
  lantern_silk: {
    name: 'Red silk lanterns',
    desc: 'Four of them under the awning. Guests tip a little more.'
  },
  noren_curtain: {
    name: 'Indigo cloth curtain',
    desc: 'Hangs above the stoves. Waiting feels nicer.'
  },
  broth_kettle: {
    name: 'Copper stock pot',
    desc: 'The broth is always hot. Guests tip more.'
  },
  calico_cat: {
    name: 'A cushion for the cat',
    desc: 'The calico will come and nap here. Guests wait longer watching her, and petting her cheers up the whole shop.'
  },
  charcoal_regulator: {
    name: 'Spice shelf by the grill',
    desc: 'The fire stays steadier, so it’s easier to catch the golden moment.'
  },
  lofi_radio: {
    name: 'An old radio',
    desc: 'Plays music, softly. Guests sit without getting restless.'
  },
  bonsai_pine: {
    name: 'Potted pine',
    desc: 'A bit of green in the corner. Guests tip more.'
  },
  smart_fryer_timer: {
    name: 'Self-lifting fryer basket',
    desc: 'Lifts itself when the food turns golden. No more burning.'
  },
  lucky_cat_gold: {
    name: 'Lucky waving cat',
    desc: 'Guests order extra dishes more often, and tip more.'
  }
};

const EN_ACHIEVEMENTS: Record<string, { title: string; desc: string }> = {
  first_bowl: { title: 'First bowl', desc: 'Someone finished their food and liked it.' },
  night_owl_3: { title: 'Third night', desc: 'Still open on the third night.' },
  hot_streak_5: { title: 'Five in a row', desc: 'Five happy guests, one after another.' },
  perfectionist_10: { title: 'Just right, ten times', desc: 'Cooked exactly what they wanted ten times.' },
  cozy_decorator: { title: 'Looks like a real shop', desc: 'Bought four things for the shop.' },
  four_stations_master: { title: 'All four stoves', desc: 'Reached skill 12 and opened every stove.' }
};

const EN_CUSTOMERS: Record<string, { name: string; role: string; fav: string; m3: string; m8: string }> = {
  guard_minh: {
    name: 'Minh',
    role: 'Night guard at the end of the alley',
    fav: 'Pho in clear broth',
    m3: 'Has a daughter studying in the city.',
    m8: 'Leaves his raincoat outside so the floor stays dry.'
  },
  student_linh: {
    name: 'Linh',
    role: 'Art student',
    fav: 'Ramen in miso broth',
    m3: 'Always takes the seat with the best light.',
    m8: 'Pencil marks on the table corner. Hers, for sure.'
  },
  driver_tuan: {
    name: 'Tuấn',
    role: 'Night deliveries',
    fav: 'Honey glazed pork skewer',
    m3: 'Parks where he can see the bike from his seat.',
    m8: 'Points lost people to our alley for free.'
  },
  musician_khoa: {
    name: 'Khoa',
    role: 'Plays at a lounge',
    fav: 'Peach tea with peach slices',
    m3: 'The guitar gets its own chair.',
    m8: 'Taps a rhythm on the table while waiting.'
  },
  grandma_sau: {
    name: 'Mrs Sáu',
    role: 'Lives in the lane',
    fav: 'Glass noodles in clear broth',
    m3: 'Stacks her own bowl before leaving.',
    m8: 'Knows every person who walks past.'
  },
  office_ha: {
    name: 'Hà',
    role: 'Auditor, always late',
    fav: 'Dumplings with sweet chili sauce',
    m3: 'Reads the bill twice. Work habit.',
    m8: 'Laughs more than she used to.'
  },
  chef_kenji: {
    name: 'Kenji',
    role: 'Retired chef',
    fav: 'Beef and mushroom roll with garlic butter',
    m3: 'Sits closest to the stove.',
    m8: 'Nods once. That’s high praise.'
  },
  streamer_miu: {
    name: 'Miu',
    role: 'Films late-night food',
    fav: 'Blueberry soda with tapioca pearls',
    m3: 'Forgets to film whenever the food is hot.',
    m8: 'Has asked everyone here if they mind the camera.'
  }
};

const EN_QUEST_TITLES: Record<NightQuestKind, string> = {
  perfect_orders: 'Get 2 orders exactly right',
  fast_serve: 'Serve 3 guests quickly',
  streak_reach: '3 happy guests in a row',
  combo_orders: '2 guests with several dishes',
  golden_heat: 'Catch 2 dishes at golden'
};

const EN_STATIONS: Record<StationId, string> = {
  noodle: 'Noodles',
  grill: 'Grill',
  fryer: 'Fryer',
  drink: 'Drinks'
};

export function localizeIngredient(id: string, viFallback: string, lang: LanguageId): string {
  return lang === 'en' ? (EN_INGREDIENTS[id] ?? viFallback) : viFallback;
}

export function localizeDecor(id: string, field: 'name' | 'desc', viFallback: string, lang: LanguageId): string {
  if (lang !== 'en') return viFallback;
  const entry = EN_DECOR[id];
  return entry ? entry[field] : viFallback;
}

export function localizeAchievement(id: string, field: 'title' | 'desc', viFallback: string, lang: LanguageId): string {
  if (lang !== 'en') return viFallback;
  const entry = EN_ACHIEVEMENTS[id];
  return entry ? entry[field] : viFallback;
}

export function localizeCustomer(
  id: string,
  field: 'name' | 'role' | 'fav' | 'm3' | 'm8',
  viFallback: string,
  lang: LanguageId
): string {
  if (lang !== 'en') return viFallback;
  const entry = EN_CUSTOMERS[id];
  return entry ? entry[field] : viFallback;
}

export function localizeQuestTitle(kind: NightQuestKind, viFallback: string, lang: LanguageId): string {
  return lang === 'en' ? (EN_QUEST_TITLES[kind] ?? viFallback) : viFallback;
}

export function localizeStationName(id: StationId, viFallback: string, lang: LanguageId): string {
  return lang === 'en' ? (EN_STATIONS[id] ?? viFallback) : viFallback;
}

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
  setText('btn-open-guide', 'hud_guide');
  setText('btn-open-shop', 'hud_shop');
  setText('btn-open-settings', 'hud_settings');
  setText('btn-photo-mode', 'hud_photo');
  setText('btn-reset-cam', 'hud_reset_cam');
  setText('btn-dash', 'hud_dash');
  setText('btn-recipe', 'hud_recipe');
  setText('btn-counter-recipe', 'hud_recipe');
  setText('btn-deliver', 'hud_serve');
  setText('btn-toss-dish', 'hud_toss');
  setText('btn-end-endless', 'hud_end_endless');
  setText('btn-close-shop', 'hud_close');
  setText('btn-close-guide', 'hud_close');
  setText('btn-recipe-close', 'hud_close');
  setText('btn-preset-high', 'shop_preset_high');
  setText('btn-preset-balanced', 'shop_preset_balanced');
  setText('btn-preset-low', 'shop_preset_low');
  setText('btn-export-save', 'export_save');
  setText('btn-import-save', 'import_save');
  setText('shop-modal-title', 'shop_title');
  setText('shop-perf-heading', 'shop_perf_heading');
  setText('shop-play-heading', 'shop_play_heading');
  setText('shop-sound-heading', 'shop_sound_heading');
  setText('shop-save-heading', 'shop_save_heading');
  setText('shop-upgrades-heading', 'shop_upgrades_heading');
  setText('menu-catalog-heading', 'shop_catalog_heading');
  setText('shop-memories-heading', 'shop_memories_heading');
  setText('shop-diary-heading', 'shop_diary_heading');
  setText('shop-advanced-perf-summary', 'shop_advanced_perf');
  setText('lbl-sfx-vol', 'shop_sfx_vol');
  setText('lbl-amb-vol', 'shop_amb_vol');
  setText('shop-nav-diary', 'shop_nav_diary');
  setText('shop-nav-memories', 'shop_nav_memories');
  setText('shop-nav-upgrades', 'shop_nav_upgrades');
  setText('shop-nav-catalog', 'shop_nav_catalog');
  setText('shop-nav-ach', 'shop_nav_ach');
  setText('shop-nav-perf', 'shop_nav_perf');
  setText('guide-modal-title', 'guide_title');
  setText('guide-quests-heading', 'guide_quests_heading');
  setText('btn-guide-start', 'guide_back');
  setText('guide-1', 'guide_1');
  setText('guide-2', 'guide_2');
  setText('guide-3', 'guide_3');
  setText('guide-4', 'guide_4');
  setText('guide-5', 'guide_5');
  setText('guide-shortcuts-title', 'guide_shortcuts_title');
  setText('shift-modal-title', 'shift_title');
  setText('btn-share-shift', 'shift_share');
  setText('btn-double-reward', 'shift_double');
  setText('btn-next-night', 'shift_next');
  setText('lbl-diary-note', 'diary_note_label');
  setText('btn-reset-save', 'shop_reset_btn');
  setText('btn-toggle-lang', 'lang_label');
  setText('btn-counter-exit', 'counter_exit');
  setText('btn-snap-photo', 'photo_snap');
  setText('btn-exit-photo', 'photo_exit');
  setText('recipe-title', 'recipe_title');
  setText('recipe-tickets-label', 'recipe_tickets_label');
  setText('recipe-start', 'recipe_start');
  setText('welcome-kb-text', 'welcome_kb');
  setText('welcome-touch-text', 'welcome_touch');
  setText('btn-shutter', 'shutter_open');
  setText('shutter-hint', 'shutter_hint');
  setText('btn-talk-leave', 'talk_leave');
  setText('menu-label', 'hud_menu');

  const saveInput = document.getElementById('input-save-code') as HTMLInputElement | null;
  if (saveInput) saveInput.placeholder = t(lang, 'shop_save_placeholder');

  const noteInput = document.getElementById('diary-note') as HTMLInputElement | null;
  if (noteInput) noteInput.placeholder = t(lang, 'diary_note_placeholder');
}

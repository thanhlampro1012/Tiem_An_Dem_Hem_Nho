import type { LanguageId, RequestedDish } from '../types/game.ts';

/** Tên món viết như người bán ghi phiếu: ngắn, thường chữ, không dấu chấm giữa. */
type Words = Record<string, readonly [vi: string, en: string]>;

const BASES: Words = {
  ramen: ['Ramen', 'Ramen'],
  pho: ['Phở', 'Pho'],
  glass: ['Miến', 'Glass noodles'],
  pork_skewer: ['Thịt xiên', 'Pork skewer'],
  beef_mushroom: ['Bò cuộn nấm', 'Beef and mushroom roll'],
  garlic_bread: ['Bánh mì nướng', 'Grilled bread'],
  crispy_chicken: ['Gà chiên', 'Fried chicken'],
  golden_gyoza: ['Há cảo', 'Dumplings'],
  potato_wedges: ['Khoai chiên', 'Potato wedges'],
  peach_tea: ['Trà đào', 'Peach tea'],
  brown_sugar_milk: ['Trà sữa', 'Milk tea'],
  berry_mint_soda: ['Soda việt quất', 'Blueberry soda'],
  kumquat_honey: ['Trà tắc', 'Kumquat tea']
};

const FLAVOURS: Words = {
  bone_clear: ['nước trong', 'clear broth'],
  spicy_red: ['nước cay', 'spicy broth'],
  miso_cream: ['nước miso', 'miso broth'],
  honey_smoke: ['mật ong', 'honey'],
  spicy_gochu: ['sốt cay', 'spicy'],
  garlic_herb: ['bơ tỏi', 'garlic butter'],
  sweet_chili: ['chua ngọt', 'sweet chili'],
  cheese_powder: ['phô mai', 'cheese'],
  garlic_chili_salt: ['muối ớt', 'chili salt']
};

const EXTRAS: Words = {
  chashu_pork: ['thịt lát', 'pork'],
  soft_egg: ['trứng', 'egg'],
  red_shrimp: ['tôm', 'shrimp'],
  scallion_herbs: ['hành ngò', 'herbs'],
  peach_slices: ['đào miếng', 'peach slices'],
  boba_pearls: ['trân châu', 'pearls'],
  coconut_jelly: ['thạch dừa', 'coconut jelly']
};

function pick(words: Words, id: string, lang: LanguageId): string {
  const w = words[id];
  if (!w) return id;
  return lang === 'en' ? w[1] : w[0];
}

/** Chỉ tên món, ví dụ "Phở". */
export function dishBaseName(item: RequestedDish, lang: LanguageId): string {
  return pick(BASES, item.station === 'drink' ? item.liquid : item.base, lang);
}

/** Tên và vị, ví dụ "Phở nước trong", "Gà chiên phô mai". */
export function dishShortName(item: RequestedDish, lang: LanguageId): string {
  const base = dishBaseName(item, lang);
  if (item.station === 'drink') return base;
  const flavourId = item.station === 'noodle' ? item.broth : item.station === 'grill' ? item.glaze : item.coat;
  const flavour = pick(FLAVOURS, flavourId, lang);
  return lang === 'en' ? `${base}, ${flavour}` : `${base} ${flavour}`;
}

/** Phần khách dặn thêm, ví dụ "trứng, tôm, không hành". */
export function dishExtras(item: RequestedDish, lang: LanguageId): string {
  const isEn = lang === 'en';
  if (item.station === 'noodle') {
    const parts = item.toppings.map((id) => pick(EXTRAS, id, lang));
    if (!item.toppings.includes('scallion_herbs')) parts.push(isEn ? 'no herbs' : 'không hành');
    return parts.join(', ');
  }
  if (item.station === 'grill') {
    if (isEn) return item.sesame ? 'sesame' : 'no sesame';
    return item.sesame ? 'rắc mè' : 'không mè';
  }
  if (item.station === 'fryer') return '';
  const ice = isEn ? (item.hasIce ? 'iced' : 'no ice') : item.hasIce ? 'có đá' : 'không đá';
  return item.topping ? `${ice}, ${pick(EXTRAS, item.topping, lang)}` : ice;
}

export function dishFullName(item: RequestedDish, lang: LanguageId): string {
  const extras = dishExtras(item, lang);
  return extras ? `${dishShortName(item, lang)}, ${extras}` : dishShortName(item, lang);
}

/** Tiền trong quán tính bằng nghìn đồng, viết như trên bảng giá: 45k, 1.250k. */
export function formatMoney(amount: number): string {
  const n = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}k`;
}

import type {
  BrothId,
  DrinkLiquidId,
  DrinkToppingId,
  FryerBaseId,
  FryerCoatId,
  GrillBaseId,
  GrillGlazeId,
  NoodleBaseId,
  NoodleToppingId,
  StationId
} from '../types/game.ts';

export interface StationMeta {
  id: StationId;
  name: string;
  shortTag: string;
  unlockLevel: number;
  vibeNote: string;
}

export const STATIONS_META: readonly StationMeta[] = [
  {
    id: 'noodle',
    name: 'Trạm 1: Mì / Phở / Ramen Nóng Hổi',
    shortTag: '1. Mì & Phở Nóng',
    unlockLevel: 1,
    vibeNote: 'Nghi ngút khói ấm'
  },
  {
    id: 'grill',
    name: 'Trạm 2: Vỉ Nướng Than Hồng & Bánh Mì',
    shortTag: '2. Nướng Than (Lv.4)',
    unlockLevel: 4,
    vibeNote: 'Xèo xèo vàng giòn'
  },
  {
    id: 'fryer',
    name: 'Trạm 3: Chảo Chiên Giòn Ăn Kèm',
    shortTag: '3. Chiên Giòn (Lv.8)',
    unlockLevel: 8,
    vibeNote: 'Giòn rụm dầu sôi'
  },
  {
    id: 'drink',
    name: 'Trạm 4: Quầy Pha Nước Giải Khát',
    shortTag: '4. Nước Mát (Lv.12)',
    unlockLevel: 12,
    vibeNote: 'Đá lạnh hai tầng'
  }
];

export const NOODLE_BASES: readonly { id: NoodleBaseId; name: string; color: string; price: number }[] = [
  { id: 'ramen', name: 'Mì Ramen Vàng', color: '#facc15', price: 18 },
  { id: 'pho', name: 'Bánh Phở Tươi', color: '#f8fafc', price: 18 },
  { id: 'glass', name: 'Miến Dong Dai', color: '#fde047', price: 20 }
];

export const NOODLE_BROTHS: readonly { id: BrothId; name: string; color: string; rimColor: string; price: number }[] = [
  { id: 'bone_clear', name: 'Nước Hầm Xương Trong', color: 'rgba(234, 179, 8, 0.72)', rimColor: '#fef08a', price: 10 },
  { id: 'spicy_red', name: 'Nước Cay Đỏ Tứ Xuyên', color: 'rgba(220, 38, 38, 0.78)', rimColor: '#fca5a5', price: 14 },
  { id: 'miso_cream', name: 'Nước Miso Kem Béo', color: 'rgba(217, 119, 6, 0.78)', rimColor: '#fde68a', price: 14 }
];

export const NOODLE_TOPPINGS: readonly { id: NoodleToppingId; name: string; color: string; price: number }[] = [
  { id: 'chashu_pork', name: 'Thịt Thái Lát', color: '#b45309', price: 12 },
  { id: 'soft_egg', name: 'Trứng Lòng Đào', color: '#f97316', price: 10 },
  { id: 'red_shrimp', name: 'Tôm Đỏ Tươi', color: '#fb7185', price: 15 },
  { id: 'scallion_herbs', name: 'Hành Ngò Thơm', color: '#22c55e', price: 5 }
];

export const GRILL_BASES: readonly { id: GrillBaseId; name: string; color: string; price: number }[] = [
  { id: 'pork_skewer', name: 'Xiên Thịt Nướng Than', color: '#c2410c', price: 22 },
  { id: 'beef_mushroom', name: 'Xiên Bò Cuộn Nấm', color: '#7c2d12', price: 26 },
  { id: 'garlic_bread', name: 'Bánh Mì Áp Chảo', color: '#eab308', price: 18 }
];

export const GRILL_GLAZES: readonly { id: GrillGlazeId; name: string; color: string; price: number }[] = [
  { id: 'honey_smoke', name: 'Sốt Mật Ong Khói', color: '#f59e0b', price: 8 },
  { id: 'spicy_gochu', name: 'Sốt Cay Đỏ Bóng', color: '#ef4444', price: 9 },
  { id: 'garlic_herb', name: 'Bơ Tỏi Thảo Mộc', color: '#a3e635', price: 8 }
];

export const FRYER_BASES: readonly { id: FryerBaseId; name: string; color: string; price: number }[] = [
  { id: 'crispy_chicken', name: 'Gà Rán Giòn', color: '#d97706', price: 28 },
  { id: 'golden_gyoza', name: 'Há Cảo Vàng Ruộm', color: '#eab308', price: 24 },
  { id: 'potato_wedges', name: 'Khoai Tây Múi Giòn', color: '#facc15', price: 20 }
];

export const FRYER_COATS: readonly { id: FryerCoatId; name: string; color: string; price: number }[] = [
  { id: 'sweet_chili', name: 'Sốt Chua Ngọt', color: '#ef4444', price: 8 },
  { id: 'cheese_powder', name: 'Lắc Phô Mai Vàng', color: '#fbbf24', price: 10 },
  { id: 'garlic_chili_salt', name: 'Muối Ớt Tỏi Phi', color: '#fb923c', price: 7 }
];

export const DRINK_LIQUIDS: readonly {
  id: DrinkLiquidId;
  name: string;
  topColor: string;
  bottomColor: string;
  price: number;
}[] = [
  { id: 'peach_tea', name: 'Trà Đào Cam Sả', topColor: '#fb923c', bottomColor: '#c2410c', price: 22 },
  { id: 'brown_sugar_milk', name: 'Trà Sữa Đường Đen', topColor: '#fef3c7', bottomColor: '#78350f', price: 25 },
  { id: 'berry_mint_soda', name: 'Soda Việt Quất Hai Tầng', topColor: '#38bdf8', bottomColor: '#4f46e5', price: 24 },
  { id: 'kumquat_honey', name: 'Trà Tắc Mật Ong', topColor: '#fde047', bottomColor: '#ca8a04', price: 20 }
];

export const DRINK_TOPPINGS: readonly { id: DrinkToppingId; name: string; color: string; price: number }[] = [
  { id: 'peach_slices', name: 'Đào Miếng Vàng', color: '#fb923c', price: 7 },
  { id: 'boba_pearls', name: 'Trân Châu Đen', color: '#292524', price: 8 },
  { id: 'coconut_jelly', name: 'Thạch Dừa Giòn', color: '#f8fafc', price: 6 }
];

export interface CustomerOrderSummaryItem {
  id: string;
  name: string;
}

export function getStationMeta(id: StationId): StationMeta {
  return STATIONS_META.find((s) => s.id === id) ?? STATIONS_META[0]!;
}

/**
 * Đếm tổng số biến thể món đơn có thể tạo ra từ Kiến Trúc Tổ Hợp Phân Lớp (Layered Recipe Schema)
 */
export function countTotalUniqueDishVariants(): {
  noodleVariants: number;
  grillVariants: number;
  fryerVariants: number;
  drinkVariants: number;
  totalSingleDishes: number;
} {
  // 3 bases * 3 broths * (2^4 - 1 non-empty topping subsets = 15) = 135 tô mì/phở khác nhau
  const noodleVariants = NOODLE_BASES.length * NOODLE_BROTHS.length * ((1 << NOODLE_TOPPINGS.length) - 1);
  // 3 grill bases * 3 glazes * 2 (sesame yes/no) = 18 món nướng
  const grillVariants = GRILL_BASES.length * GRILL_GLAZES.length * 2;
  // 3 fryer bases * 3 coats = 9 món chiên
  const fryerVariants = FRYER_BASES.length * FRYER_COATS.length;
  // 2 (ice yes/no) * 4 liquids * (3 toppings + 1 none = 4) = 32 thức uống
  const drinkVariants = 2 * DRINK_LIQUIDS.length * (DRINK_TOPPINGS.length + 1);

  return {
    noodleVariants,
    grillVariants,
    fryerVariants,
    drinkVariants,
    totalSingleDishes: noodleVariants + grillVariants + fryerVariants + drinkVariants
  };
}

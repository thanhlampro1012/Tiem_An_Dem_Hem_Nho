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
    name: 'Bếp mì',
    shortTag: 'Mì phở',
    unlockLevel: 1,
    vibeNote: 'Nồi nước lèo luôn sôi lăn tăn.'
  },
  {
    id: 'grill',
    name: 'Vỉ nướng',
    shortTag: 'Nướng',
    unlockLevel: 4,
    vibeNote: 'Than hoa, canh hai mặt.'
  },
  {
    id: 'fryer',
    name: 'Chảo chiên',
    shortTag: 'Chiên',
    unlockLevel: 8,
    vibeNote: 'Vàng là vớt, đừng chờ.'
  },
  {
    id: 'drink',
    name: 'Quầy nước',
    shortTag: 'Nước',
    unlockLevel: 12,
    vibeNote: 'Đá viên đập tay.'
  }
];

export const NOODLE_BASES: readonly { id: NoodleBaseId; name: string; color: string; price: number }[] = [
  { id: 'ramen', name: 'Ramen', color: '#facc15', price: 18 },
  { id: 'pho', name: 'Phở', color: '#f8fafc', price: 18 },
  { id: 'glass', name: 'Miến', color: '#fde047', price: 20 }
];

export const NOODLE_BROTHS: readonly { id: BrothId; name: string; color: string; rimColor: string; price: number }[] = [
  { id: 'bone_clear', name: 'Nước trong', color: 'rgba(234, 179, 8, 0.72)', rimColor: '#fef08a', price: 10 },
  { id: 'spicy_red', name: 'Nước cay', color: 'rgba(220, 38, 38, 0.78)', rimColor: '#fca5a5', price: 14 },
  { id: 'miso_cream', name: 'Nước miso', color: 'rgba(217, 119, 6, 0.78)', rimColor: '#fde68a', price: 14 }
];

export const NOODLE_TOPPINGS: readonly { id: NoodleToppingId; name: string; color: string; price: number }[] = [
  { id: 'chashu_pork', name: 'Thịt lát', color: '#b45309', price: 12 },
  { id: 'soft_egg', name: 'Trứng lòng đào', color: '#f97316', price: 10 },
  { id: 'red_shrimp', name: 'Tôm', color: '#fb7185', price: 15 },
  { id: 'scallion_herbs', name: 'Hành ngò', color: '#22c55e', price: 5 }
];

export const GRILL_BASES: readonly { id: GrillBaseId; name: string; color: string; price: number }[] = [
  { id: 'pork_skewer', name: 'Thịt xiên', color: '#c2410c', price: 22 },
  { id: 'beef_mushroom', name: 'Bò cuộn nấm', color: '#7c2d12', price: 26 },
  { id: 'garlic_bread', name: 'Bánh mì nướng', color: '#eab308', price: 18 }
];

export const GRILL_GLAZES: readonly { id: GrillGlazeId; name: string; color: string; price: number }[] = [
  { id: 'honey_smoke', name: 'Sốt mật ong', color: '#f59e0b', price: 8 },
  { id: 'spicy_gochu', name: 'Sốt cay', color: '#ef4444', price: 9 },
  { id: 'garlic_herb', name: 'Bơ tỏi', color: '#a3e635', price: 8 }
];

export const FRYER_BASES: readonly { id: FryerBaseId; name: string; color: string; price: number }[] = [
  { id: 'crispy_chicken', name: 'Gà chiên', color: '#d97706', price: 28 },
  { id: 'golden_gyoza', name: 'Há cảo chiên', color: '#eab308', price: 24 },
  { id: 'potato_wedges', name: 'Khoai chiên', color: '#facc15', price: 20 }
];

export const FRYER_COATS: readonly { id: FryerCoatId; name: string; color: string; price: number }[] = [
  { id: 'sweet_chili', name: 'Sốt chua ngọt', color: '#ef4444', price: 8 },
  { id: 'cheese_powder', name: 'Bột phô mai', color: '#fbbf24', price: 10 },
  { id: 'garlic_chili_salt', name: 'Muối ớt tỏi', color: '#fb923c', price: 7 }
];

export const DRINK_LIQUIDS: readonly {
  id: DrinkLiquidId;
  name: string;
  topColor: string;
  bottomColor: string;
  price: number;
}[] = [
  { id: 'peach_tea', name: 'Trà đào cam sả', topColor: '#fb923c', bottomColor: '#c2410c', price: 22 },
  { id: 'brown_sugar_milk', name: 'Trà sữa đường đen', topColor: '#fef3c7', bottomColor: '#78350f', price: 25 },
  { id: 'berry_mint_soda', name: 'Soda việt quất', topColor: '#38bdf8', bottomColor: '#4f46e5', price: 24 },
  { id: 'kumquat_honey', name: 'Trà tắc mật ong', topColor: '#fde047', bottomColor: '#ca8a04', price: 20 }
];

export const DRINK_TOPPINGS: readonly { id: DrinkToppingId; name: string; color: string; price: number }[] = [
  { id: 'peach_slices', name: 'Đào miếng', color: '#fb923c', price: 7 },
  { id: 'boba_pearls', name: 'Trân châu', color: '#292524', price: 8 },
  { id: 'coconut_jelly', name: 'Thạch dừa', color: '#f8fafc', price: 6 }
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

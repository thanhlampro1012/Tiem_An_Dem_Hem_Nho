import type { PreparedDish, RequestedDish } from '../types/game.ts';
import { scoreSingleDish } from './GameCore.ts';

// Chốt công thức tại thời điểm bắt đầu nấu, không phụ thuộc khách còn ở bàn hay không.
export function finishRecipe(
  recipe: RequestedDish,
  heat = 0,
  flipped = false,
  sideBHeatOverride?: number
): PreparedDish {
  switch (recipe.station) {
    case 'noodle': return { ...recipe, toppings: [...recipe.toppings] };
    case 'drink': return { ...recipe, sealed: true };
    case 'fryer': return { ...recipe, fryHeat: heat };
    case 'grill': {
      const sideB = typeof sideBHeatOverride === 'number' ? sideBHeatOverride : (flipped ? heat : 0);
      return { ...recipe, sideAHeat: heat, sideBHeat: sideB };
    }
  }
}

export function bestSlot(dish: PreparedDish, items: readonly RequestedDish[], used: readonly boolean[]): number {
  let best = -1;
  let score = -1;
  items.forEach((item, i) => {
    if (used[i] || item.station !== dish.station) return;
    const value = scoreSingleDish(dish, item);
    if (value > score) {
      best = i;
      score = value;
    }
  });
  return best;
}

export function recipeColor(r: RequestedDish): number {
  switch (r.station) {
    case 'noodle': return { spicy_red: 0xc2341b, miso_cream: 0xe0a958, bone_clear: 0xd4a038 }[r.broth];
    case 'grill': return { beef_mushroom: 0x7c2d12, garlic_bread: 0xd99b38, pork_skewer: 0xa34314 }[r.base];
    case 'fryer': return { cheese_powder: 0xe69c29, sweet_chili: 0xde6e24, garlic_chili_salt: 0xd99116 }[r.coat];
    case 'drink': return { berry_mint_soda: 0x0284c7, brown_sugar_milk: 0x854d27, kumquat_honey: 0xeab308, peach_tea: 0xf59e0b }[r.liquid];
  }
}

// Trích ghi chú khẩu vị ngắn gọn từ thuộc tính thật của món ăn để hiện trên Kẹp Phiếu Order.
export function extractDishSpecialNote(r: RequestedDish): string {
  switch (r.station) {
    case 'noodle':
      if (r.broth === 'spicy_red') return 'Cay nồng';
      if (!r.toppings.includes('scallion_herbs')) return 'Không hành';
      if (r.toppings.length >= 3) return 'Đầy đủ';
      if (r.broth === 'miso_cream') return 'Miso béo';
      return 'Nước trong';
    case 'grill':
      if (r.glaze === 'spicy_gochu') return 'Sốt cay';
      if (r.sesame) return 'Rắc mè';
      if (r.glaze === 'garlic_herb') return 'Bơ tỏi';
      return 'Mật ong';
    case 'fryer':
      return { cheese_powder: 'Phô mai', garlic_chili_salt: 'Muối ớt', sweet_chili: 'Chua ngọt' }[r.coat];
    case 'drink':
      if (!r.hasIce) return 'Không đá';
      if (r.topping === 'boba_pearls') return 'Trân châu';
      if (r.topping === 'coconut_jelly') return 'Thạch dừa';
      if (r.topping === 'peach_slices') return 'Thêm đào';
      return 'Đá mát';
  }
}

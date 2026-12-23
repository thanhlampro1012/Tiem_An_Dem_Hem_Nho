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
    case 'noodle':
      return {
        station: 'noodle',
        base: recipe.base,
        broth: recipe.broth,
        toppings: [...recipe.toppings]
      };
    case 'drink':
      return {
        station: 'drink',
        hasIce: recipe.hasIce,
        liquid: recipe.liquid,
        topping: recipe.topping,
        sealed: true
      };
    case 'fryer':
      return {
        station: 'fryer',
        base: recipe.base,
        coat: recipe.coat,
        fryHeat: heat
      };
    case 'grill': {
      const sideB = typeof sideBHeatOverride === 'number' ? sideBHeatOverride : (flipped ? heat : 0);
      return {
        station: 'grill',
        base: recipe.base,
        glaze: recipe.glaze,
        sesame: recipe.sesame,
        sideAHeat: heat,
        sideBHeat: sideB
      };
    }
  }
}

export function bestSlot(
  dish: PreparedDish,
  items: readonly RequestedDish[],
  used: readonly boolean[],
  goldenZoneBonus = 0
): number {
  let best = -1;
  let score = -1;
  items.forEach((item, i) => {
    if (used[i] || item.station !== dish.station) return;
    const value = scoreSingleDish(dish, item, goldenZoneBonus);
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

import {
  CUSTOMERS_STORY_CONFIG
} from '../data/CustomersStoryConfig.ts';
import {
  DECOR_UPGRADES_CONFIG,
  LEVEL_XP_THRESHOLDS
} from '../data/DecorUpgradesConfig.ts';
import { dishFullName } from '../data/DishNames.ts';
import {
  DRINK_LIQUIDS,
  DRINK_TOPPINGS,
  FRYER_BASES,
  FRYER_COATS,
  GRILL_BASES,
  GRILL_GLAZES,
  NOODLE_BASES,
  NOODLE_BROTHS,
  NOODLE_TOPPINGS,
  STATIONS_META
} from '../data/RecipesConfig.ts';
import type {
  AchievementDef,
  CustomerOrder,
  DrinkDishSpec,
  EvaluationResult,
  FryerDishSpec,
  GrillDishSpec,
  HeatStatus,
  NightQuest,
  NoodleDishSpec,
  NoodleToppingId,
  PreparedDish,
  RequestedDish,
  SaveDataV1,
  StationId
} from '../types/game.ts';

export const MAX_TRAY_ITEMS = 4;

export const ACHIEVEMENTS_CONFIG: readonly AchievementDef[] = [
  {
    id: 'first_bowl',
    title: 'Tô đầu tiên',
    description: 'Có người ăn hết và khen ngon.',
    rewardCoins: 25
  },
  {
    id: 'night_owl_3',
    title: 'Đêm thứ ba',
    description: 'Đêm thứ ba quán vẫn sáng đèn.',
    rewardCoins: 60
  },
  {
    id: 'hot_streak_5',
    title: 'Năm người liền',
    description: 'Năm khách liên tiếp đều vui.',
    rewardCoins: 80
  },
  {
    id: 'perfectionist_10',
    title: 'Đúng ý mười lần',
    description: 'Mười lần nấu trúng y món khách muốn.',
    rewardCoins: 100
  },
  {
    id: 'cozy_decorator',
    title: 'Ra dáng cái quán',
    description: 'Sắm được bốn món cho quán.',
    rewardCoins: 120
  },
  {
    id: 'four_stations_master',
    title: 'Đủ bốn bếp',
    description: 'Tay nghề bậc 12, bếp nào cũng đỏ lửa.',
    rewardCoins: 200
  }
];

export interface UpgradeBonuses {
  tipBonusPct: number;
  patienceBonusPct: number;
  goldenZoneBonus: number;
  autoLiftFryer: boolean;
}

/**
 * Kẹp trần dt <= 0.1s chống nhảy nhiệt khi trình duyệt bị giật hoặc ẩn tab
 */
export function clampDeltaTime(rawDtSec: number): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return 0;
  }
  return Math.min(rawDtSec, 0.1);
}

export function computeLevelFromXp(xp: number): number {
  const safeXp = Number.isFinite(xp) && xp > 0 ? xp : 0;
  let lvl = 1;
  for (let i = 0; i < LEVEL_XP_THRESHOLDS.length; i++) {
    const threshold = LEVEL_XP_THRESHOLDS[i] ?? 0;
    if (safeXp >= threshold) {
      lvl = i + 1;
    }
  }
  return lvl;
}

export function getNextLevelXp(level: number): number {
  const safeLv = Number.isFinite(level) ? Math.floor(level) : 1;
  const idx = Math.min(Math.max(safeLv, 1), LEVEL_XP_THRESHOLDS.length - 1);
  return LEVEL_XP_THRESHOLDS[idx] ?? LEVEL_XP_THRESHOLDS[LEVEL_XP_THRESHOLDS.length - 1] ?? 2520;
}

export function getUnlockedStations(level: number, sandboxUnlockAll: boolean): StationId[] {
  if (sandboxUnlockAll) {
    return ['noodle', 'grill', 'fryer', 'drink'];
  }
  const safeLevel = Number.isFinite(level) && level >= 1 ? Math.floor(level) : 1;
  const unlocked: StationId[] = [];
  for (const st of STATIONS_META) {
    if (safeLevel >= st.unlockLevel) {
      unlocked.push(st.id);
    }
  }
  if (unlocked.length === 0) {
    unlocked.push('noodle');
  }
  return unlocked;
}

export function computeUpgradeBonuses(ownedUpgrades: readonly string[]): UpgradeBonuses {
  const ownedSet = new Set(ownedUpgrades);
  let tipBonusPct = 0;
  let patienceBonusPct = 0;
  let goldenZoneBonus = 0;
  let autoLiftFryer = false;

  for (const upg of DECOR_UPGRADES_CONFIG) {
    if (ownedSet.has(upg.id)) {
      tipBonusPct += upg.tipBonusPct;
      patienceBonusPct += upg.patienceBonusPct;
      goldenZoneBonus += upg.goldenZoneBonus;
      if (upg.autoLiftFryer) {
        autoLiftFryer = true;
      }
    }
  }
  return { tipBonusPct, patienceBonusPct, goldenZoneBonus, autoLiftFryer };
}

/**
 * Mô phỏng nhiệt nướng 1 mặt trên vỉ than hồng (0..120, Golden Zone cơ bản: 68..88)
 */
export function stepGrillHeat(currentHeat: number, rawDtSec: number, ratePerSec = 24): number {
  const dt = clampDeltaTime(rawDtSec);
  const base = Number.isFinite(currentHeat) && currentHeat >= 0 ? currentHeat : 0;
  return Math.min(120, base + dt * ratePerSec);
}

/**
 * Mô phỏng nhiệt chiên giỏ ngập dầu 180°C (0..120, Golden Zone cơ bản: 70..90)
 */
export function stepFryerHeat(
  currentHeat: number,
  rawDtSec: number,
  autoLiftFryer: boolean,
  ratePerSec = 26
): { nextHeat: number; shouldAutoLift: boolean } {
  const dt = clampDeltaTime(rawDtSec);
  const base = Number.isFinite(currentHeat) && currentHeat >= 0 ? currentHeat : 0;
  const next = Math.min(120, base + dt * ratePerSec);
  // Chỉ tự nhấc giỏ khi tiến từ dưới 82% lên điểm vàng, không kéo ngược món đã cháy (>90%) về 82%
  if (autoLiftFryer && base < 82 && next >= 82) {
    return { nextHeat: 82, shouldAutoLift: true };
  }
  return { nextHeat: next, shouldAutoLift: false };
}

export function evaluateHeatQuality(
  heat: number,
  idealMin: number,
  idealMax: number,
  goldenZoneBonus: number
): { scoreRatio: number; status: HeatStatus; minZ: number; maxZ: number } {
  const safeHeat = Number.isFinite(heat) ? heat : 0;
  const safeBonus = Number.isFinite(goldenZoneBonus) ? Math.max(0, goldenZoneBonus) : 0;
  const minZ = Math.max(40, idealMin - safeBonus * 0.5);
  const maxZ = Math.min(105, idealMax + safeBonus * 0.5);
  if (safeHeat >= minZ && safeHeat <= maxZ) {
    return { scoreRatio: 1.0, status: 'golden', minZ, maxZ };
  }
  if (safeHeat < minZ) {
    const ratio = Math.max(0, Math.min(0.62, (safeHeat / minZ) * 0.62));
    return { scoreRatio: ratio, status: 'raw', minZ, maxZ };
  }
  // Quá lửa: cháy càng nặng điểm càng tụt nhanh về 0
  const over = safeHeat - maxZ;
  const ratio = Math.max(0, 0.58 - over * 0.032);
  return { scoreRatio: ratio, status: 'burnt', minZ, maxZ };
}

/**
 * Chấm điểm độ khớp 0..100 giữa 1 món trên khay và 1 món khách yêu cầu
 */
export function scoreSingleDish(
  prepared: PreparedDish,
  requested: RequestedDish,
  goldenZoneBonus = 0
): number {
  if (prepared.station !== requested.station) {
    return 0;
  }

  if (prepared.station === 'noodle' && requested.station === 'noodle') {
    return scoreNoodleDish(prepared, requested);
  }
  if (prepared.station === 'grill' && requested.station === 'grill') {
    return scoreGrillDish(prepared, requested, goldenZoneBonus);
  }
  if (prepared.station === 'fryer' && requested.station === 'fryer') {
    return scoreFryerDish(prepared, requested, goldenZoneBonus);
  }
  if (prepared.station === 'drink' && requested.station === 'drink') {
    return scoreDrinkDish(prepared, requested);
  }
  return 0;
}

function scoreNoodleDish(
  p: NoodleDishSpec,
  r: Extract<RequestedDish, { station: 'noodle' }>
): number {
  let score = 0;
  if (p.base === r.base) score += 35;
  if (p.broth === r.broth) score += 35;

  const reqSet = new Set(r.toppings);
  const prepSet = new Set(p.toppings);
  let hits = 0;
  for (const t of reqSet) {
    if (prepSet.has(t)) hits++;
  }
  let extras = 0;
  for (const t of prepSet) {
    if (!reqSet.has(t)) extras++;
  }
  const topRatio = reqSet.size > 0 ? hits / reqSet.size : 1;
  const rawTopScore = Math.round(topRatio * 30 - extras * 8);
  const toppingScore = Math.max(-16, rawTopScore);
  return Math.max(0, Math.min(100, score + toppingScore));
}

function scoreGrillDish(
  p: GrillDishSpec,
  r: Extract<RequestedDish, { station: 'grill' }>,
  goldenZoneBonus: number
): number {
  let score = 0;
  if (p.base === r.base) score += 30;
  if (p.glaze === r.glaze) score += 15;
  if (p.sesame === r.sesame) score += 10;

  const sideA = evaluateHeatQuality(p.sideAHeat, 68, 88, goldenZoneBonus);
  const sideB = evaluateHeatQuality(p.sideBHeat, 68, 88, goldenZoneBonus);
  const heatScore = Math.round(((sideA.scoreRatio + sideB.scoreRatio) * 0.5) * 45);
  const total = Math.min(100, score + heatScore);
  // Cháy cả 2 mặt hoặc cháy nặng (>=98) một mặt không thể đạt chuẩn phục vụ
  if (
    (sideA.status === 'burnt' && sideB.status === 'burnt') ||
    (sideA.status === 'burnt' && p.sideAHeat >= 98) ||
    (sideB.status === 'burnt' && p.sideBHeat >= 98)
  ) {
    return Math.min(54, total);
  }
  return total;
}

function scoreFryerDish(
  p: FryerDishSpec,
  r: Extract<RequestedDish, { station: 'fryer' }>,
  goldenZoneBonus: number
): number {
  let score = 0;
  if (p.base === r.base) score += 35;
  if (p.coat === r.coat) score += 20;

  const fry = evaluateHeatQuality(p.fryHeat, 70, 90, goldenZoneBonus);
  const heatScore = Math.round(fry.scoreRatio * 45);
  const total = Math.min(100, score + heatScore);
  if (fry.status === 'burnt' && p.fryHeat >= 98) {
    return Math.min(54, total);
  }
  return total;
}

function scoreDrinkDish(
  p: DrinkDishSpec,
  r: Extract<RequestedDish, { station: 'drink' }>
): number {
  let score = 0;
  if (p.liquid === r.liquid) score += 45;
  if (p.hasIce === r.hasIce) score += 15;
  if (p.topping === r.topping) score += 20;
  if (p.sealed) score += 20;
  else return Math.min(55, score);
  return Math.min(100, score);
}

/**
 * Tìm phép ghép cặp không trùng lặp tối ưu nhất (Optimal Bipartite Multiset Matching)
 * giữa Khay Phục Vụ (tối đa 4 món) và Đơn Hàng Khách Gọi (1..4 món).
 */
export function evaluateTrayAgainstOrder(
  tray: readonly PreparedDish[],
  order: CustomerOrder,
  ownedUpgrades: readonly string[] = []
): EvaluationResult {
  const bonuses = computeUpgradeBonuses(ownedUpgrades);
  const reqItems = order.items;
  const totalRequested = reqItems.length;

  if (totalRequested === 0 || tray.length === 0) {
    return {
      accuracyScore: 0,
      isPass: false,
      matchedCount: 0,
      totalRequested,
      matchedRequestedIndices: [],
      matchedTrayIndices: [],
      goldenZoneHits: 0,
      earnedCoins: 0,
      tipCoins: 0,
      comboBonusCoins: 0,
      vipBonusCoins: 0,
      earnedXp: 0,
      feedbackText: 'Tay đang trống.'
    };
  }

  let bestTotalScore = -1;
  let bestMatchedCount = 0;
  let bestAssign: number[] = new Array<number>(totalRequested).fill(-1);

  const usedTray = new Array<boolean>(tray.length).fill(false);
  const currentAssign = new Array<number>(totalRequested).fill(-1);

  function search(reqIdx: number, accScore: number, accMatched: number): void {
    if (reqIdx >= totalRequested) {
      // Ưu tiên số món khớp chuẩn (>=65%) trước để không bao giờ đánh rớt khay Combo hợp lệ
      if (
        accMatched > bestMatchedCount ||
        (accMatched === bestMatchedCount && accScore > bestTotalScore)
      ) {
        bestTotalScore = accScore;
        bestMatchedCount = accMatched;
        bestAssign = [...currentAssign];
      }
      return;
    }

    // Thử ghép reqItems[reqIdx] với từng món chưa dùng trên khay
    const reqDish = reqItems[reqIdx]!;
    let triedAny = false;
    for (let tIdx = 0; tIdx < tray.length; tIdx++) {
      if (!usedTray[tIdx]) {
        triedAny = true;
        usedTray[tIdx] = true;
        currentAssign[reqIdx] = tIdx;
        const dishScore = scoreSingleDish(tray[tIdx]!, reqDish, bonuses.goldenZoneBonus);
        search(reqIdx + 1, accScore + dishScore, accMatched + (dishScore >= 65 ? 1 : 0));
        currentAssign[reqIdx] = -1;
        usedTray[tIdx] = false;
      }
    }

    // Trường hợp khay ít món hơn số món khách gọi -> bỏ trống slot yêu cầu này (0 điểm)
    if (!triedAny || tray.length < totalRequested) {
      currentAssign[reqIdx] = -1;
      search(reqIdx + 1, accScore, accMatched);
    }
  }

  search(0, 0, 0);

  const matchedRequestedIndices: number[] = [];
  const matchedTrayIndices: number[] = [];
  let goldenZoneHits = 0;

  for (let rIdx = 0; rIdx < totalRequested; rIdx++) {
    const tIdx = bestAssign[rIdx] ?? -1;
    if (tIdx >= 0 && tIdx < tray.length) {
      const prepared = tray[tIdx]!;
      const reqDish = reqItems[rIdx]!;
      const dishScore = scoreSingleDish(prepared, reqDish, bonuses.goldenZoneBonus);
      if (dishScore >= 65) {
        matchedRequestedIndices.push(rIdx);
        matchedTrayIndices.push(tIdx);
        if (prepared.station === 'grill') {
          const sA = evaluateHeatQuality(prepared.sideAHeat, 68, 88, bonuses.goldenZoneBonus);
          const sB = evaluateHeatQuality(prepared.sideBHeat, 68, 88, bonuses.goldenZoneBonus);
          if (sA.status === 'golden' && sB.status === 'golden') goldenZoneHits += 1;
        } else if (prepared.station === 'fryer') {
          const fr = evaluateHeatQuality(prepared.fryHeat, 70, 90, bonuses.goldenZoneBonus);
          if (fr.status === 'golden') goldenZoneHits += 1;
        }
      }
    }
  }

  // Phạt nhẹ nếu làm dư món khách không gọi để lên khay
  const extraItemsPenalty = Math.max(0, tray.length - totalRequested) * 10;
  const rawAvg = bestTotalScore / totalRequested;
  const accuracyScore = Math.max(0, Math.min(100, Math.round(rawAvg - extraItemsPenalty)));
  const isPass = accuracyScore >= 60 && bestMatchedCount === totalRequested;

  const baseOrderValue = reqItems.reduce(
    (sum, item) => sum + (Number.isFinite(item.basePrice) && item.basePrice > 0 ? item.basePrice : 0),
    0
  );
  if (!isPass) {
    const consolation = accuracyScore >= 35 ? Math.max(4, Math.round(baseOrderValue * 0.2)) : 0;
    return {
      accuracyScore,
      isPass: false,
      matchedCount: bestMatchedCount,
      totalRequested,
      matchedRequestedIndices,
      matchedTrayIndices,
      goldenZoneHits,
      earnedCoins: consolation,
      tipCoins: 0,
      comboBonusCoins: 0,
      vipBonusCoins: 0,
      earnedXp: consolation > 0 ? 4 : 1,
      feedbackText:
        bestMatchedCount < totalRequested
          ? 'Thiếu hoặc nhầm món.'
          : 'Món chưa đúng ý khách.'
    };
  }

  const earnedCoins = Math.round(baseOrderValue * (0.75 + (accuracyScore / 100) * 0.35));
  const safeMaxPat = Number.isFinite(order.maxPatienceSec) ? order.maxPatienceSec : 0;
  const safeRemPat = Number.isFinite(order.remainingPatienceSec) ? order.remainingPatienceSec : safeMaxPat * 0.5;
  const patienceRatio =
    safeMaxPat > 0
      ? Math.max(0, Math.min(1, safeRemPat / safeMaxPat))
      : 0.5;

  const goldenTipBonus = goldenZoneHits * 4;
  const rawTip =
    baseOrderValue * (0.12 + patienceRatio * 0.22) * (accuracyScore >= 90 ? 1.25 : 0.85) +
    goldenTipBonus;
  const tipCoins = Math.round(rawTip * (1 + bonuses.tipBonusPct / 100));
  const comboBonusCoins = order.isCombo && totalRequested >= 2 ? Math.round(earnedCoins * 0.25) : 0;
  const vipBonusCoins = Boolean(order.isVip) && accuracyScore >= 90 ? Math.round(earnedCoins * 0.5) : 0;
  const earnedXp = Math.round(14 + totalRequested * 9 + (accuracyScore >= 90 ? 8 : 2) + (vipBonusCoins > 0 ? 10 : 0));

  let feedbackText = 'Khách ăn ngon.';
  if (vipBonusCoins > 0) {
    feedbackText = 'Khách đặc biệt ăn rất ưng.';
  } else if (accuracyScore >= 92) {
    feedbackText = 'Đúng y món khách muốn.';
  }

  return {
    accuracyScore,
    isPass: true,
    matchedCount: bestMatchedCount,
    totalRequested,
    matchedRequestedIndices,
    matchedTrayIndices,
    goldenZoneHits,
    earnedCoins,
    tipCoins,
    comboBonusCoins,
    vipBonusCoins,
    earnedXp,
    feedbackText
  };
}

function pickRandom<T>(arr: readonly T[], rng: () => number): T {
  const idx = Math.min(arr.length - 1, Math.max(0, Math.floor(rng() * arr.length)));
  return arr[idx]!;
}

type WithoutLabel<T> = T extends RequestedDish ? Omit<T, 'label'> : never;

function withLabel(dish: WithoutLabel<RequestedDish>): RequestedDish {
  const full: RequestedDish = { ...dish, label: '' };
  full.label = dishFullName(full, 'vi');
  return full;
}

export function buildRequestedDishForStation(station: StationId, rng: () => number = Math.random): RequestedDish {
  if (station === 'noodle') {
    const base = pickRandom(NOODLE_BASES, rng);
    const broth = pickRandom(NOODLE_BROTHS, rng);
    // Hỗ trợ đầy đủ từ 1 đến 4 topping (15 tổ hợp khác rỗng x 3 cốt sợi x 3 nước dùng = 135 tô)
    const countRoll = rng();
    const desiredCount = countRoll < 0.28 ? 1 : countRoll < 0.65 ? 2 : countRoll < 0.9 ? 3 : 4;
    const pool = [...NOODLE_TOPPINGS];
    const picked: NoodleToppingId[] = [];
    let topPrice = 0;
    for (let i = 0; i < desiredCount && pool.length > 0; i++) {
      const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
      const t = pool.splice(idx, 1)[0]!;
      picked.push(t.id);
      topPrice += t.price;
    }
    return withLabel({
      station: 'noodle',
      base: base.id,
      broth: broth.id,
      toppings: picked,
      basePrice: base.price + broth.price + topPrice
    });
  }

  if (station === 'grill') {
    const base = pickRandom(GRILL_BASES, rng);
    const glaze = pickRandom(GRILL_GLAZES, rng);
    const sesame = rng() >= 0.45;
    return withLabel({
      station: 'grill',
      base: base.id,
      glaze: glaze.id,
      sesame,
      basePrice: base.price + glaze.price + (sesame ? 3 : 0)
    });
  }

  if (station === 'fryer') {
    const base = pickRandom(FRYER_BASES, rng);
    const coat = pickRandom(FRYER_COATS, rng);
    return withLabel({
      station: 'fryer',
      base: base.id,
      coat: coat.id,
      basePrice: base.price + coat.price
    });
  }

  const liquid = pickRandom(DRINK_LIQUIDS, rng);
  const hasIce = rng() >= 0.25;
  const hasTop = rng() >= 0.25;
  const topObj = hasTop ? pickRandom(DRINK_TOPPINGS, rng) : null;
  return withLabel({
    station: 'drink',
    hasIce,
    liquid: liquid.id,
    topping: topObj ? topObj.id : null,
    basePrice: liquid.price + (topObj ? topObj.price : 0) + 4
  });
}

let orderSeqCounter = 1;

/**
 * Sinh đơn hàng đảm bảo 100% chỉ yêu cầu các Trạm đã mở khóa, hỗ trợ Khay Combo đa trạm cuốn hút
 */
export function generateCustomerOrder(
  level: number,
  sandboxUnlockAll: boolean,
  ownedUpgrades: readonly string[] = [],
  rng: () => number = Math.random,
  excludeCustomerId?: string | readonly string[],
  isVip = false,
  comboBias = false
): CustomerOrder {
  const unlocked = getUnlockedStations(level, sandboxUnlockAll);
  const bonuses = computeUpgradeBonuses(ownedUpgrades);
  const hasLuckyCat = ownedUpgrades.includes('lucky_cat_gold');
  const vipPreferredIds = new Set(['chef_kenji', 'streamer_miu', 'musician_khoa', 'office_ha']);
  const basePool = isVip
    ? CUSTOMERS_STORY_CONFIG.filter((c) => vipPreferredIds.has(c.id))
    : CUSTOMERS_STORY_CONFIG;
  const excludedSet =
    typeof excludeCustomerId === 'string'
      ? new Set([excludeCustomerId])
      : Array.isArray(excludeCustomerId)
        ? new Set(excludeCustomerId)
        : null;
  const candidateCustomers = excludedSet
    ? basePool.filter((c) => !excludedSet.has(c.id))
    : basePool;
  const customer = pickRandom(
    candidateCustomers.length > 0 ? candidateCustomers : CUSTOMERS_STORY_CONFIG,
    rng
  );

  // Quyết định số lượng món trong đơn (1..3, hoặc tối đa 4 khi mở đủ 4 trạm)
  let itemCount = 1;
  if (unlocked.length >= 2) {
    const roll = rng();
    const boostCombo = comboBias || hasLuckyCat;
    if (boostCombo) {
      const t4 = comboBias ? 0.45 : 0.62;
      const t3 = comboBias ? 0.55 : 0.68;
      const t2 = comboBias ? 0.12 : 0.25;
      if (unlocked.length >= 4 && roll > t4) {
        itemCount = 3 + (rng() > (comboBias ? 0.5 : 0.58) ? 1 : 0);
      } else if (unlocked.length >= 3 && roll > t3) {
        itemCount = 3;
      } else if (roll > t2) {
        itemCount = 2;
      }
    } else if (unlocked.length >= 4 && roll > 0.72) {
      itemCount = 3 + (rng() > 0.65 ? 1 : 0); // 3 hoặc 4 món Combo đầy đủ Nóng - Nướng - Giòn - Mát
    } else if (unlocked.length >= 3 && roll > 0.78) {
      itemCount = 3;
    } else if (roll > 0.35) {
      itemCount = 2;
    }
  }
  itemCount = Math.min(MAX_TRAY_ITEMS, itemCount);

  const items: RequestedDish[] = [];
  // Xáo trộn Fisher-Yates chuẩn không thiên lệch để rải đều qua các trạm đã mở khóa
  const shuffledStations = [...unlocked];
  for (let i = shuffledStations.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffledStations[i]!;
    shuffledStations[i] = shuffledStations[j]!;
    shuffledStations[j] = tmp;
  }
  // Ưu tiên món thuộc trạm tủ của khách (nếu trạm đó đã mở khóa) khoảng 55% để tăng tính cá nhân hóa
  if (unlocked.includes(customer.favoriteStation) && rng() < 0.55) {
    const favIdx = shuffledStations.indexOf(customer.favoriteStation);
    if (favIdx > 0) {
      const fav = shuffledStations[favIdx]!;
      shuffledStations[favIdx] = shuffledStations[0]!;
      shuffledStations[0] = fav;
    }
  }
  for (let i = 0; i < itemCount; i++) {
    const st = shuffledStations[i % shuffledStations.length]!;
    items.push(buildRequestedDishForStation(st, rng));
  }

  const extraComboTime = (itemCount - 1) * 18 + (isVip ? 8 : 0);
  const maxPatienceSec = Math.round(
    (customer.basePatienceSec + extraComboTime) * (1 + bonuses.patienceBonusPct / 100)
  );

  orderSeqCounter += 1;
  return {
    orderId: `ord_${orderSeqCounter}`,
    customerId: customer.id,
    items,
    isCombo: itemCount >= 2,
    isVip,
    maxPatienceSec,
    remainingPatienceSec: maxPatienceSec,
    greetingLine: pickRandom(customer.greetings, rng)
  };
}

/**
 * Sinh 2 Nhiệm Vụ Ca Đêm phù hợp 100% với các Trạm đã mở khóa ở cấp độ hiện tại
 */
export function generateNightQuests(
  level: number,
  sandboxUnlockAll: boolean,
  nightNumber: number,
  rng: () => number = Math.random
): NightQuest[] {
  const unlocked = getUnlockedStations(level, sandboxUnlockAll);
  const candidates: NightQuest[] = [
    {
      id: `q_perf_${nightNumber}`,
      kind: 'perfect_orders',
      title: 'Nấu đúng ý 2 khách',
      target: 2,
      progress: 0,
      rewardCoins: 35,
      rewardXp: 24,
      claimed: false
    },
    {
      id: `q_fast_${nightNumber}`,
      kind: 'fast_serve',
      title: 'Mang món nhanh cho 3 khách',
      target: 3,
      progress: 0,
      rewardCoins: 32,
      rewardXp: 20,
      claimed: false
    },
    {
      id: `q_streak_${nightNumber}`,
      kind: 'streak_reach',
      title: '3 khách vui liền nhau',
      target: 3,
      progress: 0,
      rewardCoins: 38,
      rewardXp: 22,
      claimed: false
    }
  ];

  if (unlocked.length >= 2) {
    candidates.push({
      id: `q_combo_${nightNumber}`,
      kind: 'combo_orders',
      title: '2 khách gọi nhiều món',
      target: 2,
      progress: 0,
      rewardCoins: 52,
      rewardXp: 30,
      claimed: false
    });
  }
  if (unlocked.includes('grill') || unlocked.includes('fryer')) {
    candidates.push({
      id: `q_gold_${nightNumber}`,
      kind: 'golden_heat',
      title: '2 món gắp đúng lúc vàng',
      target: 2,
      progress: 0,
      rewardCoins: 46,
      rewardXp: 26,
      claimed: false
    });
  }

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }
  return candidates.slice(0, 2);
}

export interface QuestProgressEvent {
  isPass: boolean;
  accuracyScore: number;
  isCombo: boolean;
  goldenZoneHits: number;
  patienceRatio01: number;
  currentStreak: number;
}

export function advanceNightQuests(
  quests: readonly NightQuest[],
  evt: QuestProgressEvent
): NightQuest[] {
  const newlyCompleted: NightQuest[] = [];
  if (!evt.isPass) return newlyCompleted;

  for (const q of quests) {
    if (q.claimed) continue;
    if (q.kind === 'perfect_orders' && evt.accuracyScore >= 90) {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.kind === 'combo_orders' && evt.isCombo) {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.kind === 'golden_heat' && evt.goldenZoneHits > 0) {
      q.progress = Math.min(q.target, q.progress + evt.goldenZoneHits);
    } else if (q.kind === 'fast_serve' && evt.patienceRatio01 >= 0.55) {
      q.progress = Math.min(q.target, q.progress + 1);
    } else if (q.kind === 'streak_reach') {
      q.progress = Math.min(q.target, Math.max(q.progress, evt.currentStreak));
    }

    if (q.progress >= q.target && !q.claimed) {
      q.claimed = true;
      newlyCompleted.push(q);
    }
  }
  return newlyCompleted;
}

export function evaluateNewAchievements(save: SaveDataV1): AchievementDef[] {
  const owned = new Set(save.unlockedAchievements);
  const newlyUnlocked: AchievementDef[] = [];
  for (const ach of ACHIEVEMENTS_CONFIG) {
    if (owned.has(ach.id)) continue;
    let met = false;
    if (ach.id === 'first_bowl') met = save.totalServed >= 1;
    else if (ach.id === 'night_owl_3') met = save.nightNumber >= 3;
    else if (ach.id === 'hot_streak_5') met = save.bestStreak >= 5;
    else if (ach.id === 'perfectionist_10') met = save.perfectServed >= 10;
    else if (ach.id === 'cozy_decorator') met = save.ownedUpgrades.length >= 4;
    else if (ach.id === 'four_stations_master') met = save.level >= 12;

    if (met) {
      newlyUnlocked.push(ach);
    }
  }
  return newlyUnlocked;
}

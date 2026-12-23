export type StationId = 'noodle' | 'grill' | 'fryer' | 'drink';

export type NoodleBaseId = 'ramen' | 'pho' | 'glass';
export type BrothId = 'bone_clear' | 'spicy_red' | 'miso_cream';
export type NoodleToppingId = 'chashu_pork' | 'soft_egg' | 'red_shrimp' | 'scallion_herbs';

export type GrillBaseId = 'pork_skewer' | 'beef_mushroom' | 'garlic_bread';
export type GrillGlazeId = 'honey_smoke' | 'spicy_gochu' | 'garlic_herb';

export type FryerBaseId = 'crispy_chicken' | 'golden_gyoza' | 'potato_wedges';
export type FryerCoatId = 'sweet_chili' | 'cheese_powder' | 'garlic_chili_salt';

export type DrinkLiquidId = 'peach_tea' | 'brown_sugar_milk' | 'berry_mint_soda' | 'kumquat_honey';
export type DrinkToppingId = 'peach_slices' | 'boba_pearls' | 'coconut_jelly';

export interface NoodleDishSpec {
  station: 'noodle';
  base: NoodleBaseId;
  broth: BrothId;
  toppings: NoodleToppingId[];
}

export interface GrillDishSpec {
  station: 'grill';
  base: GrillBaseId;
  glaze: GrillGlazeId;
  sesame: boolean;
  /** 0..120, Golden Zone chuẩn là 68..88 cho từng mặt */
  sideAHeat: number;
  sideBHeat: number;
}

export interface FryerDishSpec {
  station: 'fryer';
  base: FryerBaseId;
  coat: FryerCoatId;
  /** 0..120, Golden Zone chuẩn là 70..90 */
  fryHeat: number;
}

export interface DrinkDishSpec {
  station: 'drink';
  hasIce: boolean;
  liquid: DrinkLiquidId;
  topping: DrinkToppingId | null;
  sealed: boolean;
}

export type PreparedDish =
  | NoodleDishSpec
  | GrillDishSpec
  | FryerDishSpec
  | DrinkDishSpec;

export type RequestedDish =
  | {
      station: 'noodle';
      base: NoodleBaseId;
      broth: BrothId;
      toppings: NoodleToppingId[];
      label: string;
      basePrice: number;
    }
  | {
      station: 'grill';
      base: GrillBaseId;
      glaze: GrillGlazeId;
      sesame: boolean;
      label: string;
      basePrice: number;
    }
  | {
      station: 'fryer';
      base: FryerBaseId;
      coat: FryerCoatId;
      label: string;
      basePrice: number;
    }
  | {
      station: 'drink';
      hasIce: boolean;
      liquid: DrinkLiquidId;
      topping: DrinkToppingId | null;
      label: string;
      basePrice: number;
    };

export interface CustomerOrder {
  orderId: string;
  customerId: string;
  items: RequestedDish[];
  isCombo: boolean;
  isVip?: boolean;
  isUsualOrder?: boolean;
  maxPatienceSec: number;
  remainingPatienceSec: number;
  greetingLine: string;
}

export type HeatStatus = 'raw' | 'golden' | 'burnt';
export type CustomerMood = 'eager' | 'waiting' | 'impatient' | 'happy' | 'disappointed';
export type NightQuestKind = 'perfect_orders' | 'combo_orders' | 'golden_heat' | 'streak_reach' | 'fast_serve';
export type PerfPresetId = 'high' | 'balanced' | 'low';
export type LanguageId = 'vi' | 'en';
export type RadioChannelId = 'rain_night' | 'old_street' | 'acoustic_wood';
export type BistroThemeId = 'warm_alley' | 'crimson_festival' | 'indigo_rain';
export type NightEventId = 'cozy_regular' | 'rainstorm_special' | 'weekend_crowd' | 'lantern_festival';

export interface NightQuest {
  id: string;
  kind: NightQuestKind;
  title: string;
  target: number;
  progress: number;
  rewardCoins: number;
  rewardXp: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
}

export interface EvaluationResult {
  accuracyScore: number; // 0..100
  isPass: boolean;
  matchedCount: number;
  totalRequested: number;
  matchedRequestedIndices: number[];
  matchedTrayIndices: number[];
  goldenZoneHits: number;
  earnedCoins: number;
  tipCoins: number;
  comboBonusCoins: number;
  vipBonusCoins: number;
  earnedXp: number;
  feedbackText: string;
}

export interface DecorUpgradeDef {
  id: string;
  name: string;
  category: 'decor' | 'equipment';
  assetKey: string;
  cost: number;
  unlockLevel: number;
  tipBonusPct: number;
  patienceBonusPct: number;
  goldenZoneBonus: number;
  autoLiftFryer: boolean;
  description: string;
}

export interface CustomerProfileDef {
  id: string;
  name: string;
  roleTitle: string;
  assetKey: string;
  coatColor: string;
  accentColor: string;
  hairColor: string;
  basePatienceSec: number;
  favoriteStation: StationId;
  favoriteDishLabel: string;
  greetings: string[];
  happyLines: string[];
  storyMilestones: {
    visitsRequired: number;
    memoryNote: string;
  }[];
}

/** Một lượt khách trong nhật ký: g = khách, q = 0 lộn món / 1 ổn / 2 đúng ý, d = món, t = lần trò chuyện (0 là không). */
export interface DiaryVisit {
  g: number;
  q: number;
  d: number;
  t: number;
}

/** Một trang nhật ký: n = đêm, w = kiểu đêm, c = tiền thu, tip = tiền bo, l = số khách bỏ về, me = câu tự viết. */
export interface DiaryNight {
  n: number;
  w: NightEventId;
  c: number;
  tip: number;
  l: number;
  v: DiaryVisit[];
  me: string;
}

export interface SaveDataV1 {
  version: 1;
  coins: number;
  xp: number;
  level: number;
  nightNumber: number;
  totalServed: number;
  perfectServed: number;
  bestShiftCoins: number;
  currentStreak: number;
  bestStreak: number;
  ownedUpgrades: string[];
  unlockedAchievements: string[];
  customerVisits: Record<string, number>;
  customerPerfects: Record<string, number>;
  sandboxUnlockAll: boolean;
  audioEnabled: boolean;
  ambienceEnabled: boolean;
  sfxVolume: number;
  ambienceVolume: number;
  useWebpSprites: boolean;
  perfPreset: PerfPresetId;
  fpsCap: 30 | 60;
  dprCap: number;
  shadows3d: boolean;
  weatherFx: boolean;
  showFpsHud: boolean;
  zenMode: boolean;
  onboardingDone: boolean;
  helperLevel: number;
  endlessBestServed: number;
  endlessBestCoins: number;
  radioChannel: RadioChannelId;
  bistroTheme: BistroThemeId;
  language: LanguageId;
  manualRecipeMode: boolean;
  alleyFeastActiveNight: number;
  /** Các lựa chọn đã nói với từng khách, ví dụ { guard_minh: "01" }. */
  talkLog: Record<string, string>;
  diary: DiaryNight[];
  checksum: number;
}

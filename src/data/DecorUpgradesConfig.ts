import type { DecorUpgradeDef } from '../types/game.ts';

/**
 * Bật sẵn trong giai đoạn phát triển Anti IDE để có nút "Thử Đủ 4 Trạm (Lv.12)";
 * Đổi DEV_SANDBOX_ENABLED thành false khi xuất bản LIVE chính thức để ẩn nút thử nghiệm
 * và khóa hoàn toàn chế độ Sandbox nhằm bảo toàn trải nghiệm cày cuốc chuẩn.
 */
export const DEV_SANDBOX_ENABLED = false;
export const DEV_SANDBOX_TOGGLE_VISIBLE = DEV_SANDBOX_ENABLED;
export const SANDBOX_REWARD_UNLOCK_LEVEL = 12;
export const HELPER_UPGRADE_COSTS: readonly number[] = [220, 420, 720];
export const ALLEY_FEAST_COST = 350;

export function isLocalDevOrigin(): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (typeof cap?.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return false;
  }
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return proto === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '';
}

export function isSandboxToggleAvailable(level: number): boolean {
  return DEV_SANDBOX_ENABLED || isLocalDevOrigin() || level >= SANDBOX_REWARD_UNLOCK_LEVEL;
}

/**
 * Chế độ chơi thử 4 Trạm khi người chơi chưa đạt Lv.12 (chỉ cho thử bếp, không mở khóa mua đồ vượt cấp vào save chính)
 */
export function isSandboxPracticeMode(level: number, sandboxUnlockAll: boolean): boolean {
  return sandboxUnlockAll && level < SANDBOX_REWARD_UNLOCK_LEVEL;
}

/**
 * Bật kết xuất trực tiếp bộ 55 ảnh .webp Bán tả thực phân lớp trong public/assets/;
 * tự động fallback tức thì về lớp vẽ Canvas thủ tục khi mở file:// độc lập hoặc tệp đang tải.
 */
export const USE_CUSTOM_WEBP_SPRITES = true;

/**
 * Ngưỡng XP tích lũy để đạt từng Cấp độ (Cấp 1 -> Cấp 15)
 * Cân bằng theo chuẩn Prompt 3.1:
 * Trạm 1: Lv.1 | Trạm 2: Lv.4 (~2 ca đêm) | Trạm 3: Lv.8 (~6 ca đêm) | Trạm 4: Lv.12 (~11 ca đêm)
 */
export const LEVEL_XP_THRESHOLDS: readonly number[] = [
  0,    // Lv.1 (Mở sẵn Trạm 1: Mì / Phở / Ramen)
  90,   // Lv.2
  210,  // Lv.3
  350,  // Lv.4 -> MỞ TRẠM 2: Vỉ Nướng Than Hồng & Bánh Mì Áp Chảo (~12 đơn / 2 ca đêm)
  540,  // Lv.5
  760,  // Lv.6
  1010, // Lv.7
  1300, // Lv.8 -> MỞ TRẠM 3: Chảo Chiên Giòn Ăn Kèm (~36 đơn / 6 ca đêm)
  1580, // Lv.9
  1880, // Lv.10
  2190, // Lv.11
  2520, // Lv.12 -> MỞ TRẠM 4: Quầy Pha Nước Giải Khát Hai Tầng (~68 đơn / 11 ca đêm)
  2950, // Lv.13
  3440, // Lv.14
  4000  // Lv.15 (Bậc thầy Tiệm Đêm Hẻm Nhỏ)
];

export const DECOR_UPGRADES_CONFIG: readonly DecorUpgradeDef[] = [
  {
    id: 'lantern_silk',
    name: 'Đèn lồng lụa đỏ',
    category: 'decor',
    assetKey: 'decor_lantern_silk',
    cost: 65,
    unlockLevel: 1,
    tipBonusPct: 8,
    patienceBonusPct: 5,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Bốn cái treo dưới mái hiên. Khách bo thêm chút.'
  },
  {
    id: 'noren_curtain',
    name: 'Rèm vải chàm',
    category: 'decor',
    assetKey: 'decor_noren_curtain',
    cost: 95,
    unlockLevel: 2,
    tipBonusPct: 10,
    patienceBonusPct: 6,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Treo trên dãy bếp. Ngồi đợi thấy dễ chịu hơn.'
  },
  {
    id: 'broth_kettle',
    name: 'Nồi nước lèo bằng đồng',
    category: 'equipment',
    assetKey: 'noodle_bowl_ceramic',
    cost: 125,
    unlockLevel: 2,
    tipBonusPct: 10,
    patienceBonusPct: 6,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Nước lúc nào cũng nóng. Khách bo thêm.'
  },
  {
    id: 'calico_cat',
    name: 'Nệm cho con mèo',
    category: 'decor',
    assetKey: 'decor_calico_cat',
    cost: 140,
    unlockLevel: 3,
    tipBonusPct: 12,
    patienceBonusPct: 12,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Con tam thể sẽ qua đây ngủ. Khách ngồi ngắm nó nên đợi lâu hơn, vuốt nó một cái là cả quán vui.'
  },
  {
    id: 'charcoal_regulator',
    name: 'Kệ gia vị cạnh vỉ nướng',
    category: 'equipment',
    assetKey: 'decor_spice_shelf',
    cost: 190,
    unlockLevel: 4,
    tipBonusPct: 5,
    patienceBonusPct: 0,
    goldenZoneBonus: 6,
    autoLiftFryer: false,
    description: 'Lửa đều hơn, dễ canh đúng lúc vàng.'
  },
  {
    id: 'lofi_radio',
    name: 'Cái radio cũ',
    category: 'decor',
    assetKey: 'decor_lofi_radio',
    cost: 240,
    unlockLevel: 5,
    tipBonusPct: 12,
    patienceBonusPct: 10,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Mở nhạc nho nhỏ. Khách ngồi không sốt ruột.'
  },
  {
    id: 'bonsai_pine',
    name: 'Chậu tùng',
    category: 'decor',
    assetKey: 'decor_bonsai_pine',
    cost: 380,
    unlockLevel: 7,
    tipBonusPct: 12,
    patienceBonusPct: 8,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Góc quầy có chút màu xanh. Khách bo thêm.'
  },
  {
    id: 'smart_fryer_timer',
    name: 'Giỏ chiên tự nhấc',
    category: 'equipment',
    assetKey: 'decor_brass_fan',
    cost: 480,
    unlockLevel: 8,
    tipBonusPct: 5,
    patienceBonusPct: 0,
    goldenZoneBonus: 4,
    autoLiftFryer: true,
    description: 'Vàng là tự nhấc lên, hết lo cháy.'
  },
  {
    id: 'lucky_cat_gold',
    name: 'Mèo thần tài',
    category: 'decor',
    assetKey: 'decor_lucky_cat',
    cost: 680,
    unlockLevel: 10,
    tipBonusPct: 18,
    patienceBonusPct: 10,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Khách hay gọi thêm món, và bo nhiều hơn.'
  }
];

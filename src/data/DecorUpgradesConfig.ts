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
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return proto === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '';
}

export function isSandboxToggleAvailable(level: number): boolean {
  return DEV_SANDBOX_ENABLED || isLocalDevOrigin() || level >= SANDBOX_REWARD_UNLOCK_LEVEL;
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
    name: 'Đèn Lồng Lụa Đỏ Ấm',
    category: 'decor',
    assetKey: 'decor_lantern_silk',
    cost: 65,
    unlockLevel: 1,
    tipBonusPct: 8,
    patienceBonusPct: 5,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Treo đôi đèn lồng lụa đung đưa dưới hiên gỗ (+8% Tiền Tip, +5% Kiên nhẫn).'
  },
  {
    id: 'noren_curtain',
    name: 'Rèm Vải Noren Chàm Thêu Sóng',
    category: 'decor',
    assetKey: 'decor_noren_curtain',
    cost: 95,
    unlockLevel: 2,
    tipBonusPct: 10,
    patienceBonusPct: 6,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Tấm rèm truyền thống khẽ lay mỗi khi khách bước từ màn mưa vào quán (+10% Tip).'
  },
  {
    id: 'broth_kettle',
    name: 'Nồi Hầm Xương Giữ Nhiệt Nhanh',
    category: 'equipment',
    assetKey: 'noodle_bowl_ceramic',
    cost: 125,
    unlockLevel: 2,
    tipBonusPct: 10,
    patienceBonusPct: 6,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Nồi hầm đồng giữ nước dùng luôn nóng sánh đậm vị (+10% Tip, +6% Kiên nhẫn).'
  },
  {
    id: 'calico_cat',
    name: 'Đệm Gỗ Cho Mèo Tam Thể',
    category: 'decor',
    assetKey: 'decor_calico_cat',
    cost: 140,
    unlockLevel: 3,
    tipBonusPct: 12,
    patienceBonusPct: 12,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Chú mèo nằm cuộn tròn thở êm trên kệ khiến khách đứng chờ vui vẻ lâu hơn (+12% Kiên nhẫn).'
  },
  {
    id: 'charcoal_regulator',
    name: 'Bếp Than Hoa Giữ Nhiệt Chuẩn',
    category: 'equipment',
    assetKey: 'decor_spice_shelf',
    cost: 190,
    unlockLevel: 4,
    tipBonusPct: 5,
    patienceBonusPct: 0,
    goldenZoneBonus: 6,
    autoLiftFryer: false,
    description: 'Mở rộng vùng chín vàng giòn hoàn hảo (Golden Zone) cho Vỉ Nướng & Chảo Chiên thêm +6%.'
  },
  {
    id: 'lofi_radio',
    name: 'Đài Radio Đèn Điện Tử Lo-Fi',
    category: 'decor',
    assetKey: 'decor_lofi_radio',
    cost: 240,
    unlockLevel: 5,
    tipBonusPct: 12,
    patienceBonusPct: 10,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Phát giai điệu êm ái hòa cùng tiếng mưa rơi ngoài hẻm (+12% Tip, +10% Kiên nhẫn).'
  },
  {
    id: 'bonsai_pine',
    name: 'Chậu Bonsai Tùng La Hán',
    category: 'decor',
    assetKey: 'decor_bonsai_pine',
    cost: 380,
    unlockLevel: 7,
    tipBonusPct: 12,
    patienceBonusPct: 8,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Điểm mảng xanh thanh tịnh trên góc quầy gỗ tuyết tùng (+12% Tiền Tip).'
  },
  {
    id: 'smart_fryer_timer',
    name: 'Giỏ Chiên Tự Nảy Chống Cháy',
    category: 'equipment',
    assetKey: 'decor_brass_fan',
    cost: 480,
    unlockLevel: 8,
    tipBonusPct: 5,
    patienceBonusPct: 0,
    goldenZoneBonus: 4,
    autoLiftFryer: true,
    description: 'Tự động nhấc giỏ chiên ở điểm vàng giòn 82% để bạn rảnh tay pha nước & nướng thịt!'
  },
  {
    id: 'lucky_cat_gold',
    name: 'Mèo Thần Tài Vẫy Tay Gốm Sứ',
    category: 'decor',
    assetKey: 'decor_lucky_cat',
    cost: 680,
    unlockLevel: 10,
    tipBonusPct: 18,
    patienceBonusPct: 10,
    goldenZoneBonus: 0,
    autoLiftFryer: false,
    description: 'Linh vật may mắn thu hút khách gọi Combo lớn và hào phóng tiền Tip (+18% Tip).'
  }
];

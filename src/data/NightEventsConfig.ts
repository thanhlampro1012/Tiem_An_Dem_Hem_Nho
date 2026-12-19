import type { CustomerOrder, NightEventId, StationId } from '../types/game.ts';

export interface NightEventDef {
  id: NightEventId;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  tipBonusPct: number;
  xpBonusPct: number;
  rainBias: boolean;
  comboBias: boolean;
  festivalGlow: boolean;
}

export const NIGHT_EVENTS_CONFIG: readonly NightEventDef[] = [
  {
    id: 'cozy_regular',
    titleVi: 'Đêm Hẻm Ấm Cúng',
    titleEn: 'Cozy Alley Night',
    descVi: 'Nhịp bán vừa vặn, khách quen ghé tâm sự.',
    descEn: 'Relaxed pace with familiar neighborhood regulars.',
    tipBonusPct: 0,
    xpBonusPct: 0,
    rainBias: false,
    comboBias: false,
    festivalGlow: false
  },
  {
    id: 'rainstorm_special',
    titleVi: 'Đêm Mưa Rào',
    titleEn: 'Rainstorm Rush',
    descVi: 'Mưa nặng hạt suốt đêm · +15% Xu & +15% XP khi khách hài lòng.',
    descEn: 'Heavy rain all night · +15% Coins & +15% XP on happy orders.',
    tipBonusPct: 15,
    xpBonusPct: 15,
    rainBias: true,
    comboBias: false,
    festivalGlow: false
  },
  {
    id: 'weekend_crowd',
    titleVi: 'Đêm Cuối Tuần',
    titleEn: 'Weekend Crowd',
    descVi: 'Khách ghé đông, gọi nhiều món · +20% tiền Tip.',
    descEn: 'Busy weekend crowd · +20% extra Tips.',
    tipBonusPct: 20,
    xpBonusPct: 10,
    rainBias: false,
    comboBias: true,
    festivalGlow: false
  },
  {
    id: 'lantern_festival',
    titleVi: 'Đêm Hoa Đăng',
    titleEn: 'Lantern Festival',
    descVi: 'Đèn lồng rực sáng · +25% Tip & +20% XP.',
    descEn: 'Glowing silk lanterns · +25% Tips & +20% XP.',
    tipBonusPct: 25,
    xpBonusPct: 20,
    rainBias: false,
    comboBias: false,
    festivalGlow: true
  }
];

export function getNightEventForNight(nightNumber: number): NightEventDef {
  const safeNight = Number.isFinite(nightNumber) && nightNumber >= 1 ? Math.floor(nightNumber) : 1;
  const idx = (safeNight - 1) % NIGHT_EVENTS_CONFIG.length;
  return NIGHT_EVENTS_CONFIG[idx] ?? NIGHT_EVENTS_CONFIG[0]!;
}

export function pickDailySpecialStation(
  nightNumber: number,
  unlockedStations: readonly StationId[]
): StationId {
  if (unlockedStations.length === 0) return 'noodle';
  const safeNight = Number.isFinite(nightNumber) && nightNumber >= 1 ? Math.floor(nightNumber) : 1;
  const idx = (safeNight - 1) % unlockedStations.length;
  return unlockedStations[idx] ?? 'noodle';
}

export function computeDailySpecialBonus(
  order: CustomerOrder,
  specialStation: StationId,
  isPass: boolean,
  earnedCoins: number
): number {
  if (!isPass || earnedCoins <= 0) return 0;
  const hasSpecial = order.items.some((item) => item.station === specialStation);
  if (!hasSpecial) return 0;
  return Math.round(earnedCoins * 0.3);
}

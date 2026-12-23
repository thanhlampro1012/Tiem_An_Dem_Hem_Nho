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
    titleVi: 'Đêm thường',
    titleEn: 'An ordinary night',
    descVi: 'Mưa lất phất. Khách quen chắc sẽ ghé.',
    descEn: 'Light rain. The regulars will probably drop by.',
    tipBonusPct: 0,
    xpBonusPct: 0,
    rainBias: false,
    comboBias: false,
    festivalGlow: false
  },
  {
    id: 'rainstorm_special',
    titleVi: 'Mưa lớn',
    titleEn: 'Heavy rain',
    descVi: 'Mưa suốt đêm. Ai chịu ra đường giờ này đều bo rộng tay.',
    descEn: 'Rain all night. Anyone out in this tips well.',
    tipBonusPct: 15,
    xpBonusPct: 15,
    rainBias: true,
    comboBias: false,
    festivalGlow: false
  },
  {
    id: 'weekend_crowd',
    titleVi: 'Cuối tuần',
    titleEn: 'Weekend',
    descVi: 'Đông, gọi nhiều món, bo cũng nhiều.',
    descEn: 'Busy. People order more and tip more.',
    tipBonusPct: 20,
    xpBonusPct: 10,
    rainBias: false,
    comboBias: true,
    festivalGlow: false
  },
  {
    id: 'lantern_festival',
    titleVi: 'Đêm rằm',
    titleEn: 'Lantern night',
    descVi: 'Cả hẻm treo đèn. Ai cũng vui, ai cũng bo.',
    descEn: 'The whole alley hangs lanterns. Everyone is in a good mood.',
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

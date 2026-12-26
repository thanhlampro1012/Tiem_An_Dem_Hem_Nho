import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import {
  DECOR_UPGRADES_CONFIG,
  USE_CUSTOM_WEBP_SPRITES
} from '../data/DecorUpgradesConfig.ts';
import { isValidTalkLog } from '../data/Conversations.ts';
import { sanitizeDiary } from '../data/Diary.ts';
import type {
  BistroThemeId,
  LanguageId,
  PerfPresetId,
  RadioChannelId,
  SaveDataV1
} from '../types/game.ts';
import { ACHIEVEMENTS_CONFIG, computeLevelFromXp } from './GameCore.ts';

export const SAVE_STORAGE_KEY = 'tiem_an_dem_save_v1';
export const SAVE_BACKUP_KEY = 'tiem_an_dem_save_backup_v1';
export const SAVE_CODE_PREFIX = 'MAB1:';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_UPGRADE_IDS = new Set(DECOR_UPGRADES_CONFIG.map((u) => u.id));
const VALID_CUSTOMER_IDS = new Set(CUSTOMERS_STORY_CONFIG.map((c) => c.id));
const VALID_ACHIEVEMENT_IDS = new Set(ACHIEVEMENTS_CONFIG.map((a) => a.id));

export function computeLegacySaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const payload = `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.ownedUpgrades.slice().sort().join(',')}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function computeV14SaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const payload = `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.bestShiftCoins}|${data.ownedUpgrades.slice().sort().join(',')}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function computeV15SaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const visitsStr = Object.keys(data.customerVisits)
    .sort()
    .map((k) => `${k}:${data.customerVisits[k] ?? 0}`)
    .join(',');
  const payload =
    `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.bestShiftCoins}|${data.bestStreak}|${data.helperLevel}|${data.endlessBestServed}|${data.endlessBestCoins}|${data.alleyFeastActiveNight}|` +
    `${data.ownedUpgrades.slice().sort().join(',')}|${data.unlockedAchievements.slice().sort().join(',')}|${visitsStr}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function computeSaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const visitsStr = Object.keys(data.customerVisits)
    .sort()
    .map((k) => `${k}:${data.customerVisits[k] ?? 0}`)
    .join(',');
  const talkStr = Object.keys(data.talkLog || {})
    .sort()
    .map((k) => `${k}:${data.talkLog[k] ?? ''}`)
    .join(',');
  const diaryStr = (data.diary || [])
    .map((entry) => {
      const visits = (entry.v || []).map((v) => `${v.g},${v.q},${v.d},${v.t}`).join('.');
      return `${entry.n}:${entry.w}:${entry.c}:${entry.tip}:${entry.l}:${entry.me}:${visits}`;
    })
    .join(';');
  const payload =
    `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.bestShiftCoins}|${data.bestStreak}|${data.helperLevel}|${data.endlessBestServed}|${data.endlessBestCoins}|${data.alleyFeastActiveNight}|` +
    `${data.ownedUpgrades.slice().sort().join(',')}|${data.unlockedAchievements.slice().sort().join(',')}|${visitsStr}|${talkStr}|${diaryStr}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createDefaultSave(): SaveDataV1 {
  const base: Omit<SaveDataV1, 'checksum'> = {
    version: 1,
    coins: 60,
    xp: 0,
    level: 1,
    nightNumber: 1,
    totalServed: 0,
    perfectServed: 0,
    bestShiftCoins: 0,
    currentStreak: 0,
    bestStreak: 0,
    ownedUpgrades: [],
    unlockedAchievements: [],
    customerVisits: {},
    customerPerfects: {},
    sandboxUnlockAll: false,
    audioEnabled: true,
    ambienceEnabled: true,
    sfxVolume: 100,
    ambienceVolume: 100,
    useWebpSprites: USE_CUSTOM_WEBP_SPRITES,
    perfPreset: 'balanced',
    fpsCap: 60,
    dprCap: 1.5,
    shadows3d: true,
    weatherFx: true,
    showFpsHud: false,
    zenMode: false,
    onboardingDone: false,
    helperLevel: 0,
    endlessBestServed: 0,
    endlessBestCoins: 0,
    radioChannel: 'rain_night',
    bistroTheme: 'warm_alley',
    language: 'vi',
    manualRecipeMode: false,
    alleyFeastActiveNight: 0,
    talkLog: {},
    diary: []
  };
  return {
    ...base,
    checksum: computeSaveChecksum(base)
  };
}

function sanitizeInt(val: unknown, fallback: number, minVal: number, maxVal: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fallback;
  }
  return Math.min(maxVal, Math.max(minVal, Math.floor(val)));
}

/**
 * Lọc sạch mọi dữ liệu hỏng, NaN, Infinity hoặc sửa đổi trái phép từ localStorage
 */
export function sanitizeSaveData(raw: unknown): SaveDataV1 {
  const def = createDefaultSave();
  if (!raw || typeof raw !== 'object') {
    return def;
  }
  const obj = raw as Record<string, unknown>;

  const coins = sanitizeInt(obj['coins'], def.coins, 0, 9_999_999);
  const xp = sanitizeInt(obj['xp'], def.xp, 0, 9_999_999);
  const level = Math.min(15, Math.max(1, computeLevelFromXp(xp)));
  const nightNumber = sanitizeInt(obj['nightNumber'], def.nightNumber, 1, 99_999);
  const totalServed = sanitizeInt(obj['totalServed'], def.totalServed, 0, 9_999_999);
  const perfectServed = Math.min(
    totalServed,
    sanitizeInt(obj['perfectServed'], def.perfectServed, 0, 9_999_999)
  );
  const bestShiftCoins = sanitizeInt(obj['bestShiftCoins'], 0, 0, 9_999_999);
  const currentStreak = sanitizeInt(obj['currentStreak'], 0, 0, 999_999);
  const bestStreak = Math.max(currentStreak, sanitizeInt(obj['bestStreak'], 0, 0, 999_999));

  const ownedUpgrades: string[] = [];
  if (Array.isArray(obj['ownedUpgrades'])) {
    const seen = new Set<string>();
    for (const item of obj['ownedUpgrades']) {
      if (typeof item === 'string' && VALID_UPGRADE_IDS.has(item) && !seen.has(item)) {
        seen.add(item);
        ownedUpgrades.push(item);
      }
    }
  }

  const unlockedAchievements: string[] = [];
  if (Array.isArray(obj['unlockedAchievements'])) {
    const seenAch = new Set<string>();
    for (const item of obj['unlockedAchievements']) {
      if (typeof item === 'string' && VALID_ACHIEVEMENT_IDS.has(item) && !seenAch.has(item)) {
        seenAch.add(item);
        unlockedAchievements.push(item);
      }
    }
  }

  const customerVisits: Record<string, number> = {};
  if (obj['customerVisits'] && typeof obj['customerVisits'] === 'object') {
    const rawVisits = obj['customerVisits'] as Record<string, unknown>;
    for (const cid of VALID_CUSTOMER_IDS) {
      if (cid in rawVisits) {
        customerVisits[cid] = sanitizeInt(rawVisits[cid], 0, 0, 999_999);
      }
    }
  }

  const customerPerfects: Record<string, number> = {};
  if (obj['customerPerfects'] && typeof obj['customerPerfects'] === 'object') {
    const rawPerf = obj['customerPerfects'] as Record<string, unknown>;
    for (const cid of VALID_CUSTOMER_IDS) {
      if (cid in rawPerf) {
        const cap = customerVisits[cid] ?? 0;
        customerPerfects[cid] = Math.min(cap, sanitizeInt(rawPerf[cid], 0, 0, 999_999));
      }
    }
  }

  const sandboxUnlockAll = typeof obj['sandboxUnlockAll'] === 'boolean' ? obj['sandboxUnlockAll'] : false;
  const audioEnabled = typeof obj['audioEnabled'] === 'boolean' ? obj['audioEnabled'] : true;
  const ambienceEnabled = typeof obj['ambienceEnabled'] === 'boolean' ? obj['ambienceEnabled'] : true;
  const sfxVolume = sanitizeInt(obj['sfxVolume'], 100, 0, 100);
  const ambienceVolume = sanitizeInt(obj['ambienceVolume'], 100, 0, 100);
  const useWebpSprites =
    typeof obj['useWebpSprites'] === 'boolean' ? obj['useWebpSprites'] : USE_CUSTOM_WEBP_SPRITES;
  const rawPreset = obj['perfPreset'];
  const perfPreset: PerfPresetId =
    rawPreset === 'high' || rawPreset === 'balanced' || rawPreset === 'low' ? rawPreset : 'balanced';
  const fpsCap: 30 | 60 = obj['fpsCap'] === 30 ? 30 : 60;
  const rawDpr = obj['dprCap'];
  const dprCap =
    rawDpr === 0.75 || rawDpr === 1 || rawDpr === 1.5 || rawDpr === 2 ? rawDpr : 1.5;
  const shadows3d = typeof obj['shadows3d'] === 'boolean' ? obj['shadows3d'] : true;
  const weatherFx = typeof obj['weatherFx'] === 'boolean' ? obj['weatherFx'] : true;
  const showFpsHud = typeof obj['showFpsHud'] === 'boolean' ? obj['showFpsHud'] : false;
  const zenMode = typeof obj['zenMode'] === 'boolean' ? obj['zenMode'] : false;
  const onboardingDone =
    typeof obj['onboardingDone'] === 'boolean' ? obj['onboardingDone'] : totalServed >= 1;
  const helperLevel = sanitizeInt(obj['helperLevel'], 0, 0, 3);
  const endlessBestServed = sanitizeInt(obj['endlessBestServed'], 0, 0, 999_999);
  const endlessBestCoins = sanitizeInt(obj['endlessBestCoins'], 0, 0, 9_999_999);
  const rawRadio = obj['radioChannel'];
  const radioChannel: RadioChannelId =
    rawRadio === 'rain_night' || rawRadio === 'old_street' || rawRadio === 'acoustic_wood'
      ? rawRadio
      : 'rain_night';
  const rawTheme = obj['bistroTheme'];
  const bistroTheme: BistroThemeId =
    rawTheme === 'warm_alley' || rawTheme === 'crimson_festival' || rawTheme === 'indigo_rain'
      ? rawTheme
      : 'warm_alley';
  const rawLang = obj['language'];
  const language: LanguageId = rawLang === 'en' ? 'en' : 'vi';
  const manualRecipeMode = typeof obj['manualRecipeMode'] === 'boolean' ? obj['manualRecipeMode'] : false;
  const alleyFeastActiveNight = sanitizeInt(obj['alleyFeastActiveNight'], 0, 0, 99_999);

  const talkLog: Record<string, string> = {};
  if (obj['talkLog'] && typeof obj['talkLog'] === 'object') {
    const rawTalks = obj['talkLog'] as Record<string, unknown>;
    for (const cid of VALID_CUSTOMER_IDS) {
      const picks = rawTalks[cid];
      if (typeof picks === 'string' && picks.length > 0 && isValidTalkLog(cid, picks)) {
        talkLog[cid] = picks;
      }
    }
  }
  const diary = sanitizeDiary(obj['diary']);

  const cleanBase: Omit<SaveDataV1, 'checksum'> = {
    version: 1,
    coins,
    xp,
    level,
    nightNumber,
    totalServed,
    perfectServed,
    bestShiftCoins,
    currentStreak,
    bestStreak,
    ownedUpgrades,
    unlockedAchievements,
    customerVisits,
    customerPerfects,
    sandboxUnlockAll,
    audioEnabled,
    ambienceEnabled,
    sfxVolume,
    ambienceVolume,
    useWebpSprites,
    perfPreset,
    fpsCap,
    dprCap,
    shadows3d,
    weatherFx,
    showFpsHud,
    zenMode,
    onboardingDone,
    helperLevel,
    endlessBestServed,
    endlessBestCoins,
    radioChannel,
    bistroTheme,
    language,
    manualRecipeMode,
    alleyFeastActiveNight,
    talkLog,
    diary
  };

  return {
    ...cleanBase,
    checksum: computeSaveChecksum(cleanBase)
  };
}

interface NodeBufferCtorLike {
  from(input: string, enc: string): { toString(enc: string): string };
}

interface GlobalWithBuffer {
  Buffer?: NodeBufferCtorLike;
}

function encodeUtf8ToBase64(text: string): string {
  if (typeof btoa === 'function' && typeof TextEncoder === 'function') {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]!);
    }
    return btoa(bin);
  }
  const g = globalThis as unknown as GlobalWithBuffer;
  if (g.Buffer) {
    return g.Buffer.from(text, 'utf8').toString('base64');
  }
  return '';
}

function decodeBase64ToUtf8(b64: string): string | null {
  try {
    if (typeof atob === 'function' && typeof TextDecoder === 'function') {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    }
    const g = globalThis as unknown as GlobalWithBuffer;
    if (g.Buffer) {
      return g.Buffer.from(b64, 'base64').toString('utf8');
    }
    return null;
  } catch {
    return null;
  }
}

export function verifySaveJsonString(jsonStr: string | null): SaveDataV1 | null {
  if (!jsonStr) return null;
  try {
    const parsed: unknown = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    const sanitized = sanitizeSaveData(parsed);

    // Kiểm tra chữ ký checksum (hỗ trợ nâng cấp mượt từ bản lưu v1.3 trước đó, vẫn chặn giả mạo/hỏng)
    if (typeof rec['checksum'] === 'number' && Number.isFinite(rec['checksum'])) {
      const rawLevel = typeof rec['level'] === 'number' ? rec['level'] : sanitized.level;
      const candidateBase: Omit<SaveDataV1, 'checksum'> = {
        ...sanitized,
        level: Math.floor(rawLevel)
      };
      const storedSum = rec['checksum'] >>> 0;
      const expected = computeSaveChecksum(candidateBase);
      const expectedV15 = computeV15SaveChecksum(candidateBase);
      const expectedV14 = computeV14SaveChecksum(candidateBase);
      const expectedLegacy = computeLegacySaveChecksum(candidateBase);
      if (
        storedSum !== expected &&
        storedSum !== expectedV15 &&
        storedSum !== expectedV14 &&
        storedSum !== expectedLegacy
      ) {
        return null;
      }
    } else {
      return null;
    }
    return sanitized;
  } catch {
    return null;
  }
}

/**
 * Xuất chuỗi mã lưu an toàn có checksum để chuyển tiến trình quán giữa điện thoại & PC
 */
export function exportSaveCode(data: SaveDataV1): string {
  const clean = sanitizeSaveData(data);
  return `${SAVE_CODE_PREFIX}${encodeUtf8ToBase64(JSON.stringify(clean))}`;
}

/**
 * Giải mã & xác thực checksum chuỗi mã lưu; trả về null nếu chuỗi hỏng hoặc bị giả mạo
 */
export function importSaveCode(code: string): SaveDataV1 | null {
  const trimmed = code.trim();
  if (!trimmed.startsWith(SAVE_CODE_PREFIX)) return null;
  const payload = trimmed.slice(SAVE_CODE_PREFIX.length).replace(/\s+/g, '');
  if (!payload || payload.length > 32768) return null;
  const jsonStr = decodeBase64ToUtf8(payload);
  return verifySaveJsonString(jsonStr);
}

export function detectRecommendedDevicePreset(): {
  perfPreset: PerfPresetId;
  fpsCap: 30 | 60;
  dprCap: number;
  shadows3d: boolean;
  weatherFx: boolean;
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return { perfPreset: 'balanced', fpsCap: 60, dprCap: 1.5, shadows3d: true, weatherFx: true };
  }
  const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 4;
  const rawMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
  const mem = typeof rawMem === 'number' && Number.isFinite(rawMem) ? rawMem : 8;
  const hasCoarseMatch =
    typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)').matches : false;
  const isCoarseTouch =
    hasCoarseMatch ||
    ((navigator.maxTouchPoints ?? 0) > 0 && Math.min(window.innerWidth, window.innerHeight) <= 760);
  if (cores <= 2 || mem <= 2 || (isCoarseTouch && typeof rawMem === 'number' && rawMem <= 4 && cores <= 4)) {
    return { perfPreset: 'low', fpsCap: 30, dprCap: 1, shadows3d: false, weatherFx: false };
  }
  if (isCoarseTouch) {
    return { perfPreset: 'balanced', fpsCap: 60, dprCap: 1, shadows3d: true, weatherFx: true };
  }
  return { perfPreset: 'balanced', fpsCap: 60, dprCap: 1.5, shadows3d: true, weatherFx: true };
}

export class SaveManager {
  private storage: StorageLike | null;

  constructor(customStorage?: StorageLike | null) {
    if (customStorage !== undefined) {
      this.storage = customStorage;
    } else if (typeof window !== 'undefined') {
      try {
        this.storage = window.localStorage ?? null;
      } catch {
        this.storage = null;
      }
    } else {
      this.storage = null;
    }
  }

  private safeGetItem(key: string): string | null {
    if (!this.storage) return null;
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  private tryParseAndVerify(jsonStr: string | null): SaveDataV1 | null {
    return verifySaveJsonString(jsonStr);
  }

  public load(): SaveDataV1 {
    if (!this.storage) {
      return sanitizeSaveData({ ...createDefaultSave(), ...detectRecommendedDevicePreset() });
    }
    const rawMain = this.safeGetItem(SAVE_STORAGE_KEY);
    const primary = this.tryParseAndVerify(rawMain);
    if (primary) {
      return primary;
    }
    const rawBackup = this.safeGetItem(SAVE_BACKUP_KEY);
    const backup = this.tryParseAndVerify(rawBackup);
    if (backup) {
      this.save(backup);
      return backup;
    }
    const base = createDefaultSave();
    const fresh = sanitizeSaveData({ ...base, ...detectRecommendedDevicePreset() });
    this.save(fresh);
    return fresh;
  }

  public save(data: SaveDataV1): SaveDataV1 {
    const clean = sanitizeSaveData(data);
    if (this.storage) {
      try {
        const payload = JSON.stringify(clean);
        this.storage.setItem(SAVE_STORAGE_KEY, payload);
        if (this.safeGetItem(SAVE_STORAGE_KEY) === payload) {
          this.storage.setItem(SAVE_BACKUP_KEY, payload);
        }
      } catch {
        // Bỏ qua nếu trình duyệt khóa chế độ ẩn danh chặt
      }
    }
    return clean;
  }

  public reset(): SaveDataV1 {
    const fresh = sanitizeSaveData({ ...createDefaultSave(), ...detectRecommendedDevicePreset() });
    if (this.storage) {
      try {
        this.storage.removeItem(SAVE_STORAGE_KEY);
        this.storage.removeItem(SAVE_BACKUP_KEY);
      } catch {
        // ignore
      }
    }
    return this.save(fresh);
  }
}

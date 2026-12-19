import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { DECOR_UPGRADES_CONFIG } from '../data/DecorUpgradesConfig.ts';
import type { SaveDataV1 } from '../types/game.ts';
import { computeLevelFromXp } from './GameCore.ts';

export const SAVE_STORAGE_KEY = 'tiem_an_dem_save_v1';
export const SAVE_BACKUP_KEY = 'tiem_an_dem_save_backup_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const VALID_UPGRADE_IDS = new Set(DECOR_UPGRADES_CONFIG.map((u) => u.id));
const VALID_CUSTOMER_IDS = new Set(CUSTOMERS_STORY_CONFIG.map((c) => c.id));

export function computeLegacySaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const payload = `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.ownedUpgrades.slice().sort().join(',')}`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function computeSaveChecksum(data: Omit<SaveDataV1, 'checksum'>): number {
  const payload = `${data.version}|${data.coins}|${data.xp}|${data.level}|${data.nightNumber}|${data.totalServed}|${data.perfectServed}|${data.bestShiftCoins}|${data.ownedUpgrades.slice().sort().join(',')}`;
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
    customerVisits: {},
    customerPerfects: {},
    sandboxUnlockAll: false,
    audioEnabled: true,
    ambienceEnabled: true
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
  const level = Math.min(50, Math.max(1, computeLevelFromXp(xp)));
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
        const cap = customerVisits[cid] ?? 999_999;
        customerPerfects[cid] = Math.min(cap, sanitizeInt(rawPerf[cid], 0, 0, 999_999));
      }
    }
  }

  const sandboxUnlockAll = typeof obj['sandboxUnlockAll'] === 'boolean' ? obj['sandboxUnlockAll'] : false;
  const audioEnabled = typeof obj['audioEnabled'] === 'boolean' ? obj['audioEnabled'] : true;
  const ambienceEnabled = typeof obj['ambienceEnabled'] === 'boolean' ? obj['ambienceEnabled'] : true;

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
    customerVisits,
    customerPerfects,
    sandboxUnlockAll,
    audioEnabled,
    ambienceEnabled
  };

  return {
    ...cleanBase,
    checksum: computeSaveChecksum(cleanBase)
  };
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
        const expectedLegacy = computeLegacySaveChecksum(candidateBase);
        if (storedSum !== expected && storedSum !== expectedLegacy) {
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

  public load(): SaveDataV1 {
    if (!this.storage) {
      return createDefaultSave();
    }
    const primary = this.tryParseAndVerify(this.safeGetItem(SAVE_STORAGE_KEY));
    if (primary) {
      return primary;
    }
    const backup = this.tryParseAndVerify(this.safeGetItem(SAVE_BACKUP_KEY));
    if (backup) {
      this.save(backup);
      return backup;
    }
    const fresh = createDefaultSave();
    this.save(fresh);
    return fresh;
  }

  public save(data: SaveDataV1): SaveDataV1 {
    const clean = sanitizeSaveData(data);
    if (this.storage) {
      try {
        const payload = JSON.stringify(clean);
        this.storage.setItem(SAVE_STORAGE_KEY, payload);
        this.storage.setItem(SAVE_BACKUP_KEY, payload);
      } catch {
        // Bỏ qua nếu trình duyệt khóa chế độ ẩn danh chặt
      }
    }
    return clean;
  }

  public reset(): SaveDataV1 {
    const fresh = createDefaultSave();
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

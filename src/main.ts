import { ProceduralAsmrAudio } from './audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from './data/CustomersStoryConfig.ts';
import {
  DECOR_UPGRADES_CONFIG,
  DEV_SANDBOX_ENABLED,
  DEV_SANDBOX_TOGGLE_VISIBLE
} from './data/DecorUpgradesConfig.ts';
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
} from './data/RecipesConfig.ts';
import { DioramaStage } from './engine/DioramaStage.ts';
import { PlatformBridge } from './platform/PlatformBridge.ts';
import {
  ACHIEVEMENTS_CONFIG,
  advanceNightQuests,
  clampDeltaTime,
  computeLevelFromXp,
  computeUpgradeBonuses,
  evaluateHeatQuality,
  evaluateNewAchievements,
  evaluateTrayAgainstOrder,
  generateCustomerOrder,
  generateNightQuests,
  getNextLevelXp,
  getUnlockedStations,
  MAX_TRAY_ITEMS
} from './state/GameCore.ts';
import {
  exportSaveCode,
  importSaveCode,
  SaveManager
} from './state/SaveManager.ts';
import { StationWorkspace } from './stations/StationControllers.ts';
import type {
  CustomerOrder,
  NightQuest,
  PreparedDish,
  SaveDataV1,
  StationId
} from './types/game.ts';

const ORDERS_PER_NIGHT_SHIFT = 6;

export class MidnightAlleyGameApp {
  private saveManager = new SaveManager();
  private save: SaveDataV1;
  private audio: ProceduralAsmrAudio;
  private platform = new PlatformBridge();
  private workspace = new StationWorkspace();
  private stage: DioramaStage;

  private activeStation: StationId = 'noodle';
  private tray: PreparedDish[] = [];
  private currentOrder: CustomerOrder | null = null;
  private nightQuests: NightQuest[] = [];
  private ordersCompletedInShift = 0;
  private coinsEarnedInShift = 0;
  private servedPassInShift = 0;
  private perfectInShift = 0;
  private tipsInShift = 0;
  private comboBonusInShift = 0;
  private shiftModalOpen = false;
  private shopModalOpen = false;
  private guideModalOpen = false;
  private rewardClaimedThisShift = false;
  private rewardRequestPending = false;
  private resetConfirmArmed = false;
  private toastTimeoutId: number | null = null;

  private lastFrameTime = 0;
  private customerReactionTimer = 0;
  private customerReactionPositive = true;
  private wasGrillHeatedEnough = false;
  private wasFryerHeatedEnough = false;
  private lastBgHeatSignature = '';
  private lastStationHintText = '';
  private lastPatiencePct = -1;
  private cachedPatienceFillEl: HTMLElement | null = null;
  private cachedBonuses = computeUpgradeBonuses([]);
  private activePressedButton: HTMLElement | null = null;

  constructor() {
    this.save = this.saveManager.load();
    if (!DEV_SANDBOX_ENABLED && this.save.sandboxUnlockAll) {
      this.save.sandboxUnlockAll = false;
      this.save = this.saveManager.save(this.save);
    }
    this.audio = new ProceduralAsmrAudio(
      this.save.audioEnabled,
      this.save.ambienceEnabled,
      this.save.sfxVolume,
      this.save.ambienceVolume
    );

    const canvas = document.getElementById('diorama-canvas') as HTMLCanvasElement | null;
    if (!canvas) {
      throw new Error('Không tìm thấy phần tử #diorama-canvas');
    }
    this.stage = new DioramaStage(
      canvas,
      (status) => {
        const bar = document.getElementById('asset-loader-bar');
        const fill = document.getElementById('asset-loader-fill');
        if (fill) {
          fill.style.width = `${Math.round(status.progress01 * 100)}%`;
        }
        if (bar && status.done) {
          bar.classList.add('done');
        }
      },
      this.save.useWebpSprites
    );
    this.cachedPatienceFillEl = document.getElementById('order-patience-fill');
    this.refreshCachedBonuses();

    this.bindGlobalEvents();
    void this.platform.init();
    this.refreshNightQuests();
    this.spawnNextCustomer();
    this.renderStationTabs();
    this.renderActiveStationControls();
    this.updateTopHud();

    this.platform.gameplayStart();
    this.lastFrameTime = performance.now();
    requestAnimationFrame((now) => this.loop(now));
  }

  private refreshCachedBonuses(): void {
    this.cachedBonuses = computeUpgradeBonuses(this.save.ownedUpgrades);
  }

  private clearActivePointerPress(): void {
    if (this.activePressedButton) {
      this.activePressedButton.classList.remove('is-pressing');
      this.activePressedButton = null;
    }
  }

  private bindGlobalEvents(): void {
    const unlockGesture = (evt: Event): void => {
      this.audio.unlockOnUserGesture();
      document.getElementById('welcome-sound-pill')?.classList.add('hidden');
      const target = (evt.target as HTMLElement | null)?.closest?.('button') as HTMLElement | null;
      this.clearActivePointerPress();
      if (target) {
        target.classList.add('is-pressing');
        this.activePressedButton = target;
      }
    };
    window.addEventListener('pointerdown', unlockGesture, { passive: true });
    window.addEventListener('pointerup', () => this.clearActivePointerPress(), { passive: true });
    window.addEventListener('pointercancel', () => this.clearActivePointerPress(), { passive: true });
    window.addEventListener('resize', () => this.stage.markResizeDirty(), { passive: true });
    window.addEventListener('orientationchange', () => this.stage.markResizeDirty(), { passive: true });
    window.addEventListener('blur', () => {
      this.clearActivePointerPress();
      this.lastFrameTime = performance.now();
    });
    window.addEventListener('keydown', (evt) => {
      const activeTag =
        typeof document !== 'undefined' && document.activeElement
          ? document.activeElement.tagName
          : '';
      const isTextInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
      const isControlFocused = activeTag === 'BUTTON' || isTextInputFocused;

      if (evt.key === 'Escape') {
        if (this.guideModalOpen) {
          this.closeGuideModal();
          return;
        }
        if (this.shopModalOpen) {
          this.closeShopModal();
          return;
        }
      }
      // Không kích hoạt phím tắt khi người chơi đang gõ/dán mã lưu vào ô input
      if (isTextInputFocused) return;
      document.getElementById('welcome-sound-pill')?.classList.add('hidden');
      if (this.shiftModalOpen) {
        if (evt.key === 'Enter' && !isControlFocused) {
          this.startNextNightShift();
        }
        return;
      }
      const keyLower = evt.key.toLowerCase();
      if (keyLower === 'h') {
        if (this.guideModalOpen) this.closeGuideModal();
        else this.openGuideModal();
        return;
      }
      if (keyLower === 's') {
        if (this.shopModalOpen) this.closeShopModal();
        else this.openShopModal();
        return;
      }
      if (keyLower === 'm') {
        this.save.audioEnabled = !this.save.audioEnabled;
        this.audio.setEnabled(this.save.audioEnabled);
        this.save = this.saveManager.save(this.save);
        this.updateTopHud();
        return;
      }
      if (this.shopModalOpen || this.guideModalOpen) return;

      const stationKeys: Record<string, StationId> = {
        '1': 'noodle',
        '2': 'grill',
        '3': 'fryer',
        '4': 'drink'
      };
      const targetStation = stationKeys[evt.key];
      if (targetStation) {
        this.trySwitchStation(targetStation);
        return;
      }
      if (keyLower === 'r') {
        this.resetActiveStationDraft();
        return;
      }
      if (evt.key === 'Enter' && !isControlFocused && this.tray.length > 0) {
        this.handleServeTray();
      }
    });

    const btnAudio = document.getElementById('btn-audio-toggle');
    btnAudio?.addEventListener('click', () => {
      this.save.audioEnabled = !this.save.audioEnabled;
      this.audio.setEnabled(this.save.audioEnabled);
      this.save = this.saveManager.save(this.save);
      this.updateTopHud();
    });

    const btnAmbience = document.getElementById('btn-ambience-toggle');
    btnAmbience?.addEventListener('click', () => {
      this.save.ambienceEnabled = !this.save.ambienceEnabled;
      this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
      this.save = this.saveManager.save(this.save);
      this.updateTopHud();
    });

    const btnSandbox = document.getElementById('btn-sandbox-toggle');
    if (btnSandbox) {
      btnSandbox.style.display = DEV_SANDBOX_TOGGLE_VISIBLE ? 'inline-flex' : 'none';
      btnSandbox.addEventListener('click', () => {
        if (!DEV_SANDBOX_ENABLED) return;
        this.save.sandboxUnlockAll = !this.save.sandboxUnlockAll;
        this.save = this.saveManager.save(this.save);
        const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
        if (!unlocked.includes(this.activeStation)) {
          this.activeStation = 'noodle';
        }
        this.tray = [];
        this.refreshNightQuests();
        this.spawnNextCustomer();
        this.renderStationTabs();
        this.renderActiveStationControls();
        this.renderTrayUI();
        this.updateTopHud();
        this.showToast(
          this.save.sandboxUnlockAll
            ? 'Đã bật Chế Độ Thử Đủ 4 Trạm & Đơn Combo!'
            : 'Đã quay về Chế Độ Cày Cấp Chuẩn!'
        );
      });
    }

    const btnGuide = document.getElementById('btn-open-guide');
    btnGuide?.addEventListener('click', () => this.openGuideModal());

    const btnCloseGuide = document.getElementById('btn-close-guide');
    btnCloseGuide?.addEventListener('click', () => this.closeGuideModal());

    const btnGuideStart = document.getElementById('btn-guide-start');
    btnGuideStart?.addEventListener('click', () => this.closeGuideModal());

    const guideModalEl = document.getElementById('guide-modal');
    guideModalEl?.addEventListener('click', (evt) => {
      if (evt.target === guideModalEl && this.guideModalOpen) {
        this.closeGuideModal();
      }
    });

    const btnShop = document.getElementById('btn-open-shop');
    btnShop?.addEventListener('click', () => this.openShopModal());

    const btnCloseShop = document.getElementById('btn-close-shop');
    btnCloseShop?.addEventListener('click', () => this.closeShopModal());

    const shopModalEl = document.getElementById('shop-modal');
    shopModalEl?.addEventListener('click', (evt) => {
      if (evt.target === shopModalEl && this.shopModalOpen) {
        this.closeShopModal();
      }
    });

    const btnResetSave = document.getElementById('btn-reset-save');
    btnResetSave?.addEventListener('click', () => this.handleSafeResetSave());

    const btnGraphics = document.getElementById('btn-toggle-graphics');
    btnGraphics?.addEventListener('click', () => {
      this.save.useWebpSprites = !this.save.useWebpSprites;
      this.stage.setUseWebpSprites(this.save.useWebpSprites);
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.showToast(
        this.save.useWebpSprites
          ? '🖼️ Đã bật đồ họa 55 ảnh .webp bán tả thực (tự fallback Canvas trên file://)'
          : '🎨 Đã chuyển sang chế độ vẽ Canvas thủ tục siêu mượt!'
      );
    });

    const sliderSfx = document.getElementById('slider-sfx-vol') as HTMLInputElement | null;
    sliderSfx?.addEventListener('input', () => {
      const val = Number(sliderSfx.value);
      this.save.sfxVolume = Number.isFinite(val) ? Math.min(100, Math.max(0, Math.round(val))) : 100;
      this.audio.setSfxVolume(this.save.sfxVolume);
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
    });

    const sliderAmb = document.getElementById('slider-amb-vol') as HTMLInputElement | null;
    sliderAmb?.addEventListener('input', () => {
      const val = Number(sliderAmb.value);
      this.save.ambienceVolume = Number.isFinite(val) ? Math.min(100, Math.max(0, Math.round(val))) : 100;
      this.audio.setAmbienceVolume(this.save.ambienceVolume);
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
    });

    const btnExportSave = document.getElementById('btn-export-save');
    btnExportSave?.addEventListener('click', () => this.handleExportSaveCode());

    const btnImportSave = document.getElementById('btn-import-save');
    btnImportSave?.addEventListener('click', () => this.handleImportSaveCode());

    const btnServe = document.getElementById('btn-serve-order');
    btnServe?.addEventListener('click', () => this.handleServeTray());

    const btnNextNight = document.getElementById('btn-next-night');
    btnNextNight?.addEventListener('click', () => this.startNextNightShift());

    const btnDoubleReward = document.getElementById('btn-double-reward');
    btnDoubleReward?.addEventListener('click', () => void this.handleClaimDoubleShiftReward());
  }

  private handleSafeResetSave(): void {
    const btn = document.getElementById('btn-reset-save');
    if (!this.resetConfirmArmed) {
      this.resetConfirmArmed = true;
      if (btn) btn.textContent = '⚠️ Bấm Lần Nữa Để Xác Nhận Xóa Lưu';
      return;
    }
    this.resetConfirmArmed = false;
    if (btn) btn.textContent = '🔄 Đặt Lại Tiến Trình Quán';
    this.save = this.saveManager.reset();
    this.refreshCachedBonuses();
    this.audio.setEnabled(this.save.audioEnabled);
    this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
    this.audio.setSfxVolume(this.save.sfxVolume);
    this.audio.setAmbienceVolume(this.save.ambienceVolume);
    this.stage.setUseWebpSprites(this.save.useWebpSprites);
    this.activeStation = 'noodle';
    this.tray = [];
    this.ordersCompletedInShift = 0;
    this.coinsEarnedInShift = 0;
    this.servedPassInShift = 0;
    this.perfectInShift = 0;
    this.tipsInShift = 0;
    this.comboBonusInShift = 0;
    this.wasGrillHeatedEnough = false;
    this.wasFryerHeatedEnough = false;
    this.customerReactionTimer = 0;
    this.lastBgHeatSignature = '';
    this.workspace.resetNoodle();
    this.workspace.resetGrill();
    this.workspace.resetFryer();
    this.workspace.resetDrink();
    this.closeShopModal();
    this.refreshNightQuests();
    this.spawnNextCustomer();
    this.renderStationTabs();
    this.renderActiveStationControls();
    this.renderTrayUI();
    this.updateTopHud();
    this.showToast('Đã đặt lại tiến trình quán về Đêm 1 • Cấp 1!');
  }

  private refreshNightQuests(): void {
    this.nightQuests = generateNightQuests(
      this.save.level,
      this.save.sandboxUnlockAll,
      this.save.nightNumber
    );
    this.renderNightQuestsBar();
  }

  private renderNightQuestsBar(): void {
    const bar = document.getElementById('night-quests-bar');
    if (!bar) return;
    bar.innerHTML = '';
    for (const q of this.nightQuests) {
      const chip = document.createElement('span');
      chip.className = `quest-chip${q.claimed ? ' done' : ''}`;
      chip.textContent = q.claimed
        ? `✅ ${q.title} (+${q.rewardCoins} Xu)`
        : `🎯 ${q.title}: ${q.progress}/${q.target} (+${q.rewardCoins} Xu)`;
      bar.appendChild(chip);
    }
  }

  private checkAndClaimAchievements(announceToast = false): number {
    const newlyUnlocked = evaluateNewAchievements(this.save);
    if (newlyUnlocked.length === 0) return 0;
    let totalAchCoins = 0;
    for (const ach of newlyUnlocked) {
      this.save.unlockedAchievements.push(ach.id);
      this.save.coins += ach.rewardCoins;
      totalAchCoins += ach.rewardCoins;
      this.stage.spawnFloatingText(`${ach.icon} ${ach.title} +${ach.rewardCoins}`, 0.5, 0.26, '#fde047');
    }
    this.save = this.saveManager.save(this.save);
    this.audio.playCoinChime(true);
    this.platform.happyTime(0.85);
    if (announceToast) {
      const names = newlyUnlocked.map((a) => `${a.icon} ${a.title}`).join(', ');
      this.showToast(`🏆 Mở khóa Thành Tựu: ${names} (+${totalAchCoins} Xu)!`);
    }
    return totalAchCoins;
  }

  private isRainstormRush(): boolean {
    return this.ordersCompletedInShift === 2 || this.ordersCompletedInShift === 3;
  }

  private spawnNextCustomer(): void {
    const prevCustomerId = this.currentOrder?.customerId;
    const isVipNightFinale = this.ordersCompletedInShift === ORDERS_PER_NIGHT_SHIFT - 1;
    this.currentOrder = generateCustomerOrder(
      this.save.level,
      this.save.sandboxUnlockAll,
      this.save.ownedUpgrades,
      Math.random,
      prevCustomerId,
      isVipNightFinale
    );
    if (isVipNightFinale) {
      this.stage.emitBurstParticles('sparkle', 8, 0.5, 0.36, '#fde047');
    }
    this.lastPatiencePct = -1;
    if (this.cachedPatienceFillEl) {
      this.cachedPatienceFillEl.style.width = '100%';
      this.cachedPatienceFillEl.style.backgroundColor = '#22c55e';
    }
    this.audio.playDoorChime();
    // renderTrayUI tự động đồng bộ lại renderOrderTicket tránh dựng DOM 2 lần thừa
    this.renderTrayUI();
  }

  private renderOrderTicket(matchedReqIndices: readonly number[] = []): void {
    const custNameEl = document.getElementById('order-customer-name');
    const quoteEl = document.getElementById('order-customer-quote');
    const itemsEl = document.getElementById('order-items-list');
    if (!this.currentOrder || !custNameEl || !quoteEl || !itemsEl) return;

    const cust =
      CUSTOMERS_STORY_CONFIG.find((c) => c.id === this.currentOrder?.customerId) ??
      CUSTOMERS_STORY_CONFIG[0]!;

    const visitsSoFar = this.save.customerVisits[cust.id] ?? 0;
    const regularBadge = visitsSoFar >= 3 ? ' • ⭐ Khách Quen (+15% Tip)' : '';
    const vipBadge = this.currentOrder.isVip ? ' • 👑 KHÁCH VIP (x1.5 khi ≥90%)' : '';
    custNameEl.textContent = `${cust.name} • ${cust.roleTitle}${vipBadge}${regularBadge}${
      this.currentOrder.isCombo ? ' [KHAY COMBO +25%]' : ''
    }`;
    quoteEl.textContent = `"${this.currentOrder.greetingLine}"`;

    const matchedSet = new Set(matchedReqIndices);
    itemsEl.innerHTML = '';
    this.currentOrder.items.forEach((item, idx) => {
      const badge = document.createElement('button');
      badge.type = 'button';
      const isMatched = matchedSet.has(idx);
      badge.className = `order-item-pill${isMatched ? ' matched' : ''}`;
      badge.title = 'Chạm để chuyển nhanh sang trạm chế biến món này';
      const icon =
        item.station === 'noodle'
          ? '🍜'
          : item.station === 'grill'
          ? '🍢'
          : item.station === 'fryer'
          ? '🍤'
          : '🧋';
      badge.textContent = `${isMatched ? '✓ ' : ''}${icon} ${item.label}`;
      badge.addEventListener('click', () => {
        this.trySwitchStation(item.station);
      });
      itemsEl.appendChild(badge);
    });
  }

  private trySwitchStation(stationId: StationId): void {
    const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
    if (!unlocked.includes(stationId)) {
      const meta = STATIONS_META.find((m) => m.id === stationId);
      if (meta) {
        this.showToast(`Cần đạt Cấp ${meta.unlockLevel} (hoặc bật nút Thử Đủ 4 Trạm) để mở ${meta.name}!`);
      }
      return;
    }
    this.activeStation = stationId;
    this.audio.playTapPlop(460);
    this.renderStationTabs();
    this.renderActiveStationControls();
  }

  private resetActiveStationDraft(): void {
    if (this.activeStation === 'noodle') this.workspace.resetNoodle();
    else if (this.activeStation === 'grill') {
      this.workspace.resetGrill();
      this.wasGrillHeatedEnough = false;
    } else if (this.activeStation === 'fryer') {
      this.workspace.resetFryer();
      this.wasFryerHeatedEnough = false;
    } else {
      this.workspace.resetDrink();
    }
    this.audio.playTapPlop(280);
    this.renderActiveStationControls();
  }

  private getStationHeatBadge(stationId: StationId, goldenZoneBonus: number): {
    suffix: string;
    extraClass: string;
  } {
    if (stationId === 'grill' && this.workspace.grill.base) {
      const gr = this.workspace.grill;
      const curHeat = gr.activeSide === 'A' ? gr.sideAHeat : gr.sideBHeat;
      const q = evaluateHeatQuality(curHeat, 68, 88, goldenZoneBonus);
      if (q.status === 'burnt') return { suffix: ' 💨', extraClass: ' cooking-burnt' };
      if (q.status === 'golden') return { suffix: ' ✨', extraClass: ' cooking-golden' };
      if (gr.isOnGrill) return { suffix: ' 🔥', extraClass: '' };
    }
    if (stationId === 'fryer' && this.workspace.fryer.base) {
      const fr = this.workspace.fryer;
      const q = evaluateHeatQuality(fr.fryHeat, 70, 90, goldenZoneBonus);
      if (q.status === 'burnt') return { suffix: ' 💨', extraClass: ' cooking-burnt' };
      if (q.status === 'golden') return { suffix: ' ✨', extraClass: ' cooking-golden' };
      if (fr.basketSubmerged) return { suffix: ' 🫧', extraClass: '' };
    }
    return { suffix: '', extraClass: '' };
  }

  private renderStationTabs(): void {
    const container = document.getElementById('station-tabs-bar');
    if (!container) return;
    container.innerHTML = '';

    const bonuses = computeUpgradeBonuses(this.save.ownedUpgrades);
    const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
    for (const meta of STATIONS_META) {
      const isUnlocked = unlocked.includes(meta.id);
      const heatBadge = isUnlocked
        ? this.getStationHeatBadge(meta.id, bonuses.goldenZoneBonus)
        : { suffix: '', extraClass: '' };
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `station-tab-btn${this.activeStation === meta.id ? ' active' : ''}${
        !isUnlocked ? ' locked' : ''
      }${heatBadge.extraClass}`;
      btn.setAttribute?.('aria-pressed', String(this.activeStation === meta.id));
      btn.textContent = isUnlocked ? `${meta.shortTag}${heatBadge.suffix}` : `🔒 ${meta.shortTag}`;
      btn.addEventListener('click', () => {
        this.trySwitchStation(meta.id);
      });
      container.appendChild(btn);
    }
  }

  private renderActiveStationControls(): void {
    const panel = document.getElementById('station-controls-panel');
    if (!panel) return;
    panel.innerHTML = '';

    if (this.activeStation === 'noodle') {
      this.buildNoodleControls(panel);
    } else if (this.activeStation === 'grill') {
      this.buildGrillControls(panel);
    } else if (this.activeStation === 'fryer') {
      this.buildFryerControls(panel);
    } else {
      this.buildDrinkControls(panel);
    }
    this.updateStationHintBar();
  }

  private computeStationHintText(): string {
    const bonuses = computeUpgradeBonuses(this.save.ownedUpgrades);
    if (this.activeStation === 'noodle') {
      const nd = this.workspace.noodle;
      if (!nd.base) return '💡 Trạm 1: Chọn Cốt sợi (Mì/Phở/Miến) để thả vào tô gốm nóng.';
      if (!nd.broth) return '💡 Bước 2: Chan muôi Nước hầm đúng vị khách gọi trên phiếu.';
      if (nd.toppings.length === 0) return '💡 Bước 3: Gắp xếp các Topping rồi bấm "+ Đặt Lên Khay Phục Vụ".';
      return '✨ Tô mì đã nóng hổi! Bấm "+ Đặt Lên Khay Phục Vụ" hoặc thêm topping nếu cần.';
    }
    if (this.activeStation === 'grill') {
      const gr = this.workspace.grill;
      if (!gr.base) return '💡 Trạm 2: Chọn xiên thịt hoặc bánh mì để đặt lên vỉ than hồng.';
      const qA = evaluateHeatQuality(gr.sideAHeat, 68, 88, bonuses.goldenZoneBonus);
      const qB = evaluateHeatQuality(gr.sideBHeat, 68, 88, bonuses.goldenZoneBonus);
      if (qA.status === 'burnt' || qB.status === 'burnt') {
        return '⚠️ Cảnh báo quá lửa! Bấm Nhấc Khỏi Lửa hoặc gắp ra ngay kẻo khét.';
      }
      if (gr.activeSide === 'A' && qA.status === 'golden' && qB.status === 'raw') {
        return '✨ Mặt A đã vàng giòn hoàn hảo! Bấm "Lật Mặt" để nướng tiếp Mặt B.';
      }
      if (qA.status === 'golden' && qB.status === 'golden' && !gr.glaze) {
        return '✨ Cả 2 mặt đều vàng giòn! Nhấc khỏi lửa, quét Sốt bóng & đặt lên khay ngay.';
      }
      if (!gr.glaze) return '💡 Canh vùng xanh 68–88% mỗi mặt, lật đều tay rồi quét Sốt bóng.';
      return '✨ Xiên nướng thơm lừng đã sẵn sàng — bấm "+ Đặt Lên Khay Phục Vụ"!';
    }
    if (this.activeStation === 'fryer') {
      const fr = this.workspace.fryer;
      if (!fr.base) return '💡 Trạm 3: Chọn món (Gà rán / Há cảo / Khoai múi) bỏ vào giỏ inox.';
      const q = evaluateHeatQuality(fr.fryHeat, 70, 90, bonuses.goldenZoneBonus);
      if (fr.basketSubmerged) {
        if (q.status === 'burnt') return '⚠️ Dầu sôi quá lửa rồi! Bấm "Nâng Giỏ Vớt Khỏi Dầu" ngay!';
        if (q.status === 'golden') return '✨ Đạt độ giòn vàng rụm! Bấm "Nâng Giỏ Vớt Khỏi Dầu" ngay!';
        return '🫧 Đang chiên ngập dầu 180°C... Chờ thanh đo vào vùng xanh 70–90%.';
      }
      if (fr.fryHeat < 25) return '💡 Bước 2: Bấm "Hạ Giỏ Chiên Ngập Dầu" để bắt đầu chiên giòn.';
      if (!fr.coat) return '💡 Bước 3: Chọn Sốt chua ngọt / Phô mai / Muối ớt tỏi để áo gia vị.';
      return '✨ Món chiên giòn rụm sẵn sàng — bấm "+ Đặt Lên Khay Phục Vụ"!';
    }
    const dr = this.workspace.drink;
    if (!dr.liquid) return '💡 Trạm 4: Rót nền Trà/Soda hai tầng Ombre (và xúc đá nếu khách gọi).';
    if (!dr.sealed) return '💡 Chọn Topping (nếu khách gọi) rồi bấm "Kéo Cần Dập Nắp Ly!" để niêm kín.';
    return '✨ Ly nước mát lạnh đã dập kín nắp — bấm "+ Đặt Lên Khay Phục Vụ"!';
  }

  private updateStationHintBar(): void {
    const el = document.getElementById('station-hint-bar');
    if (!el) return;
    const text = this.computeStationHintText();
    if (text !== this.lastStationHintText) {
      this.lastStationHintText = text;
      el.textContent = text;
    }
  }

  private appendControlGroup(
    parent: HTMLElement,
    title: string,
    buttons: { label: string; active: boolean; onClick: () => void }[]
  ): void {
    const row = document.createElement('div');
    row.className = 'ctrl-group';
    const lbl = document.createElement('div');
    lbl.className = 'ctrl-group-title';
    lbl.textContent = title;
    row.appendChild(lbl);

    const wrap = document.createElement('div');
    wrap.className = 'ctrl-btn-wrap';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ing-btn${b.active ? ' selected' : ''}`;
      btn.setAttribute?.('aria-pressed', String(b.active));
      btn.textContent = b.label;
      btn.addEventListener('click', b.onClick);
      wrap.appendChild(btn);
    }
    row.appendChild(wrap);
    parent.appendChild(row);
  }

  private appendStationActionFooter(
    parent: HTMLElement,
    canAddToTray: boolean,
    addHint: string,
    onAdd: () => void,
    onReset: () => void
  ): void {
    const footer = document.createElement('div');
    footer.className = 'station-action-row';

    const btnReset = document.createElement('button');
    btnReset.type = 'button';
    btnReset.className = 'secondary-action-btn';
    btnReset.textContent = 'Làm Lại Món';
    btnReset.addEventListener('click', () => {
      onReset();
      this.audio.playTapPlop(280);
      this.renderActiveStationControls();
    });

    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = `primary-tray-btn${canAddToTray ? '' : ' disabled'}`;
    btnAdd.textContent = canAddToTray ? '+ Đặt Lên Khay Phục Vụ' : addHint;
    btnAdd.addEventListener('click', () => {
      if (!canAddToTray) {
        this.showToast(addHint);
        return;
      }
      if (this.tray.length >= MAX_TRAY_ITEMS) {
        this.showToast('Khay đã đầy 4 món! Hãy giao cho khách hoặc chạm vào món trên khay để bỏ bớt.');
        return;
      }
      onAdd();
    });

    footer.appendChild(btnReset);
    footer.appendChild(btnAdd);
    parent.appendChild(footer);
  }

  private buildNoodleControls(panel: HTMLElement): void {
    const nd = this.workspace.noodle;
    this.appendControlGroup(
      panel,
      '1. Chọn Cốt Sợi',
      NOODLE_BASES.map((b) => ({
        label: b.name,
        active: nd.base === b.id,
        onClick: () => {
          nd.base = b.id;
          this.workspace.triggerNoodleSpring();
          this.audio.playTapPlop(390);
          this.platform.triggerHaptic('light');
          this.renderActiveStationControls();
        }
      }))
    );

    this.appendControlGroup(
      panel,
      '2. Chan Muôi Nước Hầm',
      NOODLE_BROTHS.map((br) => ({
        label: br.name,
        active: nd.broth === br.id,
        onClick: () => {
          nd.broth = br.id;
          this.workspace.triggerBrothPour();
          this.audio.playBrothPour();
          this.platform.triggerHaptic('light');
          this.renderActiveStationControls();
        }
      }))
    );

    this.appendControlGroup(
      panel,
      '3. Gắp Xếp Topping (Chọn nhiều)',
      NOODLE_TOPPINGS.map((t) => ({
        label: t.name,
        active: nd.toppings.includes(t.id),
        onClick: () => {
          this.workspace.toggleNoodleTopping(t.id);
          this.audio.playTapPlop(520);
          this.platform.triggerHaptic('light');
          this.renderActiveStationControls();
        }
      }))
    );

    const ready = Boolean(nd.base && nd.broth);
    this.appendStationActionFooter(
      panel,
      ready,
      'Chọn Cốt sợi & Nước hầm trước',
      () => {
        const dish = this.workspace.exportNoodleDish();
        if (dish) this.pushDishToTray(dish);
      },
      () => this.workspace.resetNoodle()
    );
  }

  private buildGrillControls(panel: HTMLElement): void {
    const gr = this.workspace.grill;
    this.appendControlGroup(
      panel,
      '1. Đặt Lên Vỉ Than Hồng (Canh 68%–88% mỗi mặt)',
      GRILL_BASES.map((b) => ({
        label: b.name,
        active: gr.base === b.id,
        onClick: () => {
          // Sửa lỗi: Đổi sang loại xiên/bánh khác phải đặt lại nhiệt về 0 để không thừa hưởng nhiệt cháy của món cũ
          if (gr.base && gr.base !== b.id) {
            this.workspace.resetGrill();
            this.wasGrillHeatedEnough = false;
          }
          this.workspace.grill.base = b.id;
          this.workspace.grill.isOnGrill = true;
          this.audio.playCharcoalSizzle();
          this.platform.triggerHaptic('medium');
          this.renderActiveStationControls();
        }
      }))
    );

    this.appendControlGroup(panel, '2. Thao Tác Lửa & Lật Mặt', [
      {
        label: `🔄 Lật Mặt (Đang nướng Mặt ${gr.activeSide})`,
        active: gr.activeSide === 'B',
        onClick: () => {
          if (!gr.base) {
            this.showToast('Hãy chọn món đặt lên vỉ than trước khi lật mặt!');
            return;
          }
          this.workspace.flipGrillItem();
          this.audio.playCharcoalSizzle();
          this.platform.triggerHaptic('medium');
          this.renderActiveStationControls();
        }
      },
      {
        label: gr.isOnGrill ? '⏸ Nhấc Khỏi Lửa Giữ Nhiệt' : '🔥 Đặt Lại Lên Vỉ Lửa',
        active: !gr.isOnGrill && Boolean(gr.base),
        onClick: () => {
          if (!gr.base) {
            this.showToast('Hãy chọn món đặt lên vỉ than trước!');
            return;
          }
          gr.isOnGrill = !gr.isOnGrill;
          this.audio.playTapPlop(440);
          this.renderActiveStationControls();
        }
      },
      {
        label: gr.sesame ? '✨ Đã Rắc Mè Rang' : 'Rắc Mè Rang',
        active: gr.sesame,
        onClick: () => {
          if (!gr.base) {
            this.showToast('Hãy chọn món đặt lên vỉ than trước khi rắc mè!');
            return;
          }
          gr.sesame = !gr.sesame;
          this.audio.playTapPlop(600);
          this.renderActiveStationControls();
        }
      }
    ]);

    this.appendControlGroup(
      panel,
      '3. Quét Sốt Bóng Mượt',
      GRILL_GLAZES.map((gl) => ({
        label: gl.name,
        active: gr.glaze === gl.id,
        onClick: () => {
          if (!gr.base) {
            this.showToast('Hãy chọn món đặt lên vỉ than trước khi quét sốt!');
            return;
          }
          gr.glaze = gl.id;
          gr.glazeAnim = 1.0;
          this.stage.emitBurstParticles('sparkle', 5, 0.5, 0.76, gl.color);
          this.audio.playSauceBrush();
          this.renderActiveStationControls();
        }
      }))
    );

    const heatedEnough = gr.sideAHeat >= 25 || gr.sideBHeat >= 25;
    const ready = Boolean(gr.base && gr.glaze && heatedEnough);
    const hint = !gr.base
      ? 'Chọn món đặt lên vỉ than trước'
      : !heatedEnough
      ? 'Chờ than hồng nướng chín mặt thịt...'
      : 'Chọn Sốt quét bóng trước khi gắp ra';

    this.appendStationActionFooter(
      panel,
      ready,
      hint,
      () => {
        const dish = this.workspace.exportGrillDish();
        this.wasGrillHeatedEnough = false;
        if (dish) this.pushDishToTray(dish);
      },
      () => {
        this.workspace.resetGrill();
        this.wasGrillHeatedEnough = false;
      }
    );
  }

  private buildFryerControls(panel: HTMLElement): void {
    const fr = this.workspace.fryer;
    this.appendControlGroup(
      panel,
      '1. Chọn Món Vào Giỏ Chiên',
      FRYER_BASES.map((b) => ({
        label: b.name,
        active: fr.base === b.id,
        onClick: () => {
          // Sửa lỗi: Đổi sang món chiên khác phải reset độ giòn & nâng giỏ về trạng thái tươi mới
          if (fr.base && fr.base !== b.id) {
            this.workspace.resetFryer();
            this.wasFryerHeatedEnough = false;
          }
          this.workspace.fryer.base = b.id;
          this.audio.playTapPlop(410);
          this.renderActiveStationControls();
        }
      }))
    );

    this.appendControlGroup(panel, '2. Nhúng & Vớt Dầu Sôi 180°C (Canh 70%–90%)', [
      {
        label: fr.basketSubmerged ? '⬆️ Nâng Giỏ Vớt Khỏi Dầu!' : '⬇️ Hạ Giỏ Chiên Ngập Dầu',
        active: fr.basketSubmerged,
        onClick: () => {
          if (!fr.base) {
            this.showToast('Hãy chọn món vào giỏ trước khi hạ xuống chảo dầu!');
            return;
          }
          fr.basketSubmerged = !fr.basketSubmerged;
          if (fr.basketSubmerged) {
            this.audio.playDeepFryCrackle();
          } else {
            this.audio.playTapPlop(540);
          }
          this.platform.triggerHaptic('medium');
          this.renderActiveStationControls();
        }
      }
    ]);

    this.appendControlGroup(
      panel,
      '3. Áo Sốt / Lắc Gia Vị Giòn',
      FRYER_COATS.map((ct) => ({
        label: ct.name,
        active: fr.coat === ct.id,
        onClick: () => {
          if (!fr.base) {
            this.showToast('Hãy chọn món chiên vào giỏ trước khi áo gia vị!');
            return;
          }
          fr.coat = ct.id;
          fr.coatBurstAnim = 1.0;
          this.stage.emitBurstParticles('dust', 8, 0.5, 0.74, ct.color);
          this.audio.playSauceBrush();
          this.renderActiveStationControls();
        }
      }))
    );

    const ready = Boolean(fr.base && fr.coat && !fr.basketSubmerged && fr.fryHeat >= 25);
    const hint = fr.basketSubmerged
      ? 'Nâng giỏ vớt khỏi dầu trước!'
      : fr.fryHeat < 25
      ? 'Hạ giỏ chiên trong dầu sôi trước'
      : 'Chọn sốt / bột gia vị phủ';

    this.appendStationActionFooter(
      panel,
      ready,
      hint,
      () => {
        const dish = this.workspace.exportFryerDish();
        this.wasFryerHeatedEnough = false;
        if (dish) this.pushDishToTray(dish);
      },
      () => {
        this.workspace.resetFryer();
        this.wasFryerHeatedEnough = false;
      }
    );
  }

  private buildDrinkControls(panel: HTMLElement): void {
    const dr = this.workspace.drink;
    this.appendControlGroup(
      panel,
      '1. Rót Nền Nước Hai Tầng Ombre',
      DRINK_LIQUIDS.map((lq) => ({
        label: lq.name,
        active: dr.liquid === lq.id,
        onClick: () => {
          if (dr.sealed && dr.liquid !== lq.id) {
            dr.sealed = false;
            this.showToast('Đã mở lại nắp ly để đổi nền nước — nhớ kéo cần dập nắp lại nhé!');
          }
          dr.liquid = lq.id;
          dr.liquidFill01 = 0.08;
          this.audio.playBrothPour();
          this.renderActiveStationControls();
        }
      }))
    );

    this.appendControlGroup(panel, '2. Đá Viên & Dập Nắp Ly', [
      {
        label: dr.hasIce ? '🧊 Đã Xúc Đá Viên' : '🧊 Xúc Đá Viên',
        active: dr.hasIce,
        onClick: () => {
          if (dr.sealed) {
            dr.sealed = false;
            this.showToast('Đã mở lại nắp ly để chỉnh đá — nhớ kéo cần dập nắp lại nhé!');
          }
          dr.hasIce = !dr.hasIce;
          if (dr.hasIce) {
            dr.iceDropAnim = 1.0;
            this.stage.emitBurstParticles('sparkle', 4, 0.5, 0.72, '#e0f2fe');
          }
          this.audio.playIceClink();
          this.platform.triggerHaptic('light');
          this.renderActiveStationControls();
        }
      },
      {
        label: dr.sealed ? '✅ Đã Dập Kín Nắp Ly' : '🔒 Kéo Cần Dập Nắp Ly!',
        active: dr.sealed,
        onClick: () => {
          if (!dr.liquid) {
            this.showToast('Hãy rót nước vào ly trước khi dập nắp!');
            return;
          }
          dr.sealed = true;
          dr.leverPressAnim = 1.0;
          this.audio.playCupSealClack();
          this.platform.triggerHaptic('success');
          this.renderActiveStationControls();
        }
      }
    ]);

    this.appendControlGroup(panel, '3. Thả Topping Đồ Uống', [
      {
        label: 'Không Topping',
        active: dr.topping === null,
        onClick: () => {
          if (dr.sealed && dr.topping !== null) {
            dr.sealed = false;
            this.showToast('Đã mở lại nắp ly để bỏ topping — nhớ kéo cần dập nắp lại nhé!');
          }
          dr.topping = null;
          this.audio.playTapPlop(360);
          this.renderActiveStationControls();
        }
      },
      ...DRINK_TOPPINGS.map((tp) => ({
        label: tp.name,
        active: dr.topping === tp.id,
        onClick: () => {
          if (dr.sealed && dr.topping !== tp.id) {
            dr.sealed = false;
            this.showToast('Đã mở lại nắp ly để đổi topping — nhớ kéo cần dập nắp lại nhé!');
          }
          dr.topping = tp.id;
          dr.toppingDropAnim = 1.0;
          this.audio.playTapPlop(530);
          this.renderActiveStationControls();
        }
      }))
    ]);

    const ready = Boolean(dr.liquid && dr.sealed);
    this.appendStationActionFooter(
      panel,
      ready,
      'Rót nước & Kéo cần dập nắp ly trước',
      () => {
        const dish = this.workspace.exportDrinkDish();
        if (dish) this.pushDishToTray(dish);
      },
      () => this.workspace.resetDrink()
    );
  }

  private pushDishToTray(dish: PreparedDish): void {
    this.tray.push(dish);
    this.audio.playTapPlop(660);
    this.platform.triggerHaptic('medium');
    this.renderActiveStationControls();
    this.renderTrayUI();
  }

  private getDishSwatchColor(dish: PreparedDish): string {
    if (dish.station === 'noodle') {
      const br = NOODLE_BROTHS.find((b) => b.id === dish.broth);
      return br ? br.rimColor : '#facc15';
    }
    if (dish.station === 'grill') {
      const gl = GRILL_GLAZES.find((g) => g.id === dish.glaze);
      return gl ? gl.color : '#ea580c';
    }
    if (dish.station === 'fryer') {
      const ct = FRYER_COATS.find((c) => c.id === dish.coat);
      return ct ? ct.color : '#fbbf24';
    }
    const lq = DRINK_LIQUIDS.find((l) => l.id === dish.liquid);
    return lq ? lq.topColor : '#38bdf8';
  }

  private getDishQualityBadge(dish: PreparedDish, goldenZoneBonus: number): {
    tag: string;
    isBurnt: boolean;
  } {
    if (dish.station === 'grill') {
      const qA = evaluateHeatQuality(dish.sideAHeat, 68, 88, goldenZoneBonus);
      const qB = evaluateHeatQuality(dish.sideBHeat, 68, 88, goldenZoneBonus);
      if (qA.status === 'burnt' || qB.status === 'burnt') return { tag: ' ⚠️Cháy', isBurnt: true };
      if (qA.status === 'golden' && qB.status === 'golden') return { tag: ' ✨Vàng', isBurnt: false };
      return { tag: '', isBurnt: false };
    }
    if (dish.station === 'fryer') {
      const q = evaluateHeatQuality(dish.fryHeat, 70, 90, goldenZoneBonus);
      if (q.status === 'burnt') return { tag: ' ⚠️Cháy', isBurnt: true };
      if (q.status === 'golden') return { tag: ' ✨Giòn', isBurnt: false };
      return { tag: '', isBurnt: false };
    }
    return { tag: '', isBurnt: false };
  }

  private renderTrayUI(): void {
    const slotsEl = document.getElementById('combo-tray-slots');
    const btnServe = document.getElementById('btn-serve-order') as HTMLButtonElement | null;
    if (!slotsEl || !btnServe) return;

    const bonuses = computeUpgradeBonuses(this.save.ownedUpgrades);
    const previewEval =
      this.currentOrder && this.tray.length > 0
        ? evaluateTrayAgainstOrder(this.tray, this.currentOrder, this.save.ownedUpgrades)
        : null;
    const matchedTraySet = new Set(previewEval ? previewEval.matchedTrayIndices : []);

    this.renderOrderTicket(previewEval ? previewEval.matchedRequestedIndices : []);

    slotsEl.innerHTML = '';
    if (this.tray.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'tray-empty-hint';
      empty.textContent = 'Khay gỗ đang trống — chế biến món rồi bấm "+ Đặt Lên Khay"';
      slotsEl.appendChild(empty);
    } else {
      this.tray.forEach((dish, idx) => {
        const quality = this.getDishQualityBadge(dish, bonuses.goldenZoneBonus);
        const isMatched = matchedTraySet.has(idx);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `tray-dish-chip${quality.isBurnt ? ' warn-burnt' : isMatched ? ' matched' : ''}`;
        chip.title = 'Chạm để bỏ món này khỏi khay';
        const swatch = document.createElement('span');
        swatch.className = 'tray-thumb-dot';
        swatch.style.backgroundColor = this.getDishSwatchColor(dish);
        const labelSpan = document.createElement('span');
        labelSpan.textContent = `${this.workspace.describePreparedDish(dish)}${quality.tag} ✕`;
        chip.appendChild(swatch);
        chip.appendChild(labelSpan);
        chip.addEventListener('click', () => {
          this.tray.splice(idx, 1);
          this.audio.playTapPlop(250);
          this.renderTrayUI();
        });
        slotsEl.appendChild(chip);
      });
    }

    if (this.currentOrder && previewEval) {
      btnServe.className = `serve-customer-btn${previewEval.isPass ? ' ready-glow' : ''}`;
      btnServe.textContent = previewEval.isPass
        ? `✨ ĐỦ MÓN KHÁCH GỌI — GIAO NGAY! (${this.tray.length}/${this.currentOrder.items.length})`
        : `Giao Khay (${previewEval.matchedCount}/${this.currentOrder.items.length} món khớp)`;
    } else {
      btnServe.className = 'serve-customer-btn';
      btnServe.textContent = 'Giao Khay Cho Khách';
    }
  }

  private handleCustomerWalkOutTimeout(): void {
    if (!this.currentOrder) return;
    const leavingId = this.currentOrder.customerId;
    this.stage.triggerCustomerDeparture(leavingId, false, 0, 'Hẹn quán hôm khác nhé...');
    this.audio.playTapPlop(175);
    this.customerReactionTimer = 1.2;
    this.customerReactionPositive = false;
    this.save.currentStreak = 0;
    this.save = this.saveManager.save(this.save);
    this.ordersCompletedInShift += 1;
    this.showToast('⏰ Khách đợi lâu dưới hiên mưa nên đã rời quán... Hãy chuẩn bị đón khách kế tiếp!');
    this.updateTopHud();

    if (this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    } else {
      this.spawnNextCustomer();
    }
  }

  private handleServeTray(): void {
    if (!this.currentOrder) return;
    if (this.tray.length === 0) {
      this.showToast('Khay đang trống! Hãy đặt món ăn lên khay trước khi giao.');
      return;
    }

    const result = evaluateTrayAgainstOrder(this.tray, this.currentOrder, this.save.ownedUpgrades);
    const custProfile =
      CUSTOMERS_STORY_CONFIG.find((c) => c.id === this.currentOrder?.customerId) ??
      CUSTOMERS_STORY_CONFIG[0]!;
    const hasFavoriteStationItem = this.currentOrder.items.some(
      (it) => it.station === custProfile.favoriteStation
    );
    const favoriteBonus =
      result.isPass && hasFavoriteStationItem
        ? Math.max(2, Math.round(result.earnedCoins * 0.1))
        : 0;
    const prevVisitsForCust = this.save.customerVisits[this.currentOrder.customerId] ?? 0;
    const regularBonus =
      result.isPass && prevVisitsForCust >= 3
        ? Math.max(2, Math.round(result.tipCoins * 0.15))
        : 0;
    const rainstormBonus =
      result.isPass && this.isRainstormRush() && result.accuracyScore >= 85
        ? Math.max(3, Math.round(result.earnedCoins * 0.15))
        : 0;
    const streakBonus =
      result.isPass && this.save.currentStreak >= 2
        ? Math.max(2, Math.round(result.earnedCoins * Math.min(0.15, this.save.currentStreak * 0.03)))
        : 0;
    let totalPay =
      result.earnedCoins +
      result.tipCoins +
      result.comboBonusCoins +
      result.vipBonusCoins +
      rainstormBonus +
      regularBonus +
      streakBonus +
      favoriteBonus;

    const prevLevel = this.save.level;
    this.save.coins += totalPay;
    this.save.xp += result.earnedXp;

    let unlockedNewMemory = false;
    let questBonusCoins = 0;
    if (result.isPass) {
      this.save.totalServed += 1;
      this.servedPassInShift += 1;
      this.save.currentStreak += 1;
      if (this.save.currentStreak > this.save.bestStreak) {
        this.save.bestStreak = this.save.currentStreak;
      }
      const cid = this.currentOrder.customerId;
      const newVisitCount = (this.save.customerVisits[cid] ?? 0) + 1;
      this.save.customerVisits[cid] = newVisitCount;
      if (custProfile.storyMilestones.some((m) => m.visitsRequired === newVisitCount)) {
        unlockedNewMemory = true;
      }
      if (result.accuracyScore >= 90) {
        this.save.perfectServed += 1;
        this.perfectInShift += 1;
        this.save.customerPerfects[cid] = (this.save.customerPerfects[cid] ?? 0) + 1;
      }

      const patienceRatio01 =
        this.currentOrder.maxPatienceSec > 0
          ? this.currentOrder.remainingPatienceSec / this.currentOrder.maxPatienceSec
          : 0.5;
      const completedQuests = advanceNightQuests(this.nightQuests, {
        isPass: true,
        accuracyScore: result.accuracyScore,
        isCombo: this.currentOrder.isCombo,
        goldenZoneHits: result.goldenZoneHits,
        patienceRatio01,
        currentStreak: this.save.currentStreak
      });
      for (const cq of completedQuests) {
        questBonusCoins += cq.rewardCoins;
        this.save.coins += cq.rewardCoins;
        this.save.xp += cq.rewardXp;
        this.stage.spawnFloatingText(`🎯 XONG NV +${cq.rewardCoins} Xu!`, 0.5, 0.34, '#86efac');
      }
      totalPay += questBonusCoins;
      this.renderNightQuestsBar();

      this.tipsInShift += result.tipCoins + regularBonus + streakBonus + favoriteBonus;
      this.comboBonusInShift += result.comboBonusCoins + result.vipBonusCoins + rainstormBonus + questBonusCoins;
      this.audio.playCoinChime(this.currentOrder.isCombo || completedQuests.length > 0 || result.vipBonusCoins > 0);
      this.platform.triggerHaptic('success');
      if (result.vipBonusCoins > 0) {
        this.platform.happyTime(1.0);
      } else if (result.accuracyScore >= 92 || completedQuests.length > 0) {
        this.platform.happyTime(0.75);
      }
    } else {
      this.save.currentStreak = 0;
      this.audio.playTapPlop(190);
    }

    // Thưởng thành tựu một lần không cộng dồn vào doanh thu ca đêm (tránh bị nhân đôi bởi quảng cáo x2 cuối ca)
    this.save.level = computeLevelFromXp(this.save.xp);
    const achCoins = this.checkAndClaimAchievements(false);

    const leavingOrder = this.currentOrder;
    const leavingProfile =
      CUSTOMERS_STORY_CONFIG.find((c) => c.id === leavingOrder.customerId) ??
      CUSTOMERS_STORY_CONFIG[0]!;
    const happyLine = result.isPass
      ? leavingProfile.happyLines[
          (this.save.totalServed + this.ordersCompletedInShift) % leavingProfile.happyLines.length
        ] ?? 'Ngon lắm!'
      : 'Hơi lệch vị mất rồi...';
    this.stage.triggerCustomerDeparture(
      leavingOrder.customerId,
      result.isPass,
      result.accuracyScore,
      happyLine
    );

    if (totalPay > 0) {
      this.stage.spawnFloatingText(`+${totalPay} Xu`, 0.5, 0.54, '#fde047');
    }
    if (result.tipCoins > 0) {
      this.stage.spawnFloatingText(`+Tip ${result.tipCoins} ✨`, 0.36, 0.48, '#86efac');
    }
    if (result.comboBonusCoins > 0) {
      this.stage.spawnFloatingText(`COMBO +${result.comboBonusCoins}!`, 0.64, 0.48, '#fb923c');
    }
    if (result.vipBonusCoins > 0) {
      this.stage.spawnFloatingText(`👑 VIP +${result.vipBonusCoins}!`, 0.5, 0.30, '#fde047');
    }
    if (rainstormBonus > 0) {
      this.stage.spawnFloatingText(`⛈️ Mưa Rào +${rainstormBonus}`, 0.5, 0.44, '#7dd3fc');
    }
    if (regularBonus > 0) {
      this.stage.spawnFloatingText(`⭐ Khách Quen +${regularBonus}`, 0.28, 0.42, '#f9a8d4');
    }
    if (streakBonus > 0) {
      this.stage.spawnFloatingText(`🔥 Chuỗi x${this.save.currentStreak} +${streakBonus}`, 0.72, 0.42, '#fdba74');
    }
    if (favoriteBonus > 0) {
      this.stage.spawnFloatingText(`🍽️ Món Tủ +${favoriteBonus}`, 0.65, 0.36, '#fde68a');
    }
    if (unlockedNewMemory) {
      this.stage.spawnFloatingText('📖 MỞ KÝ ỨC MỚI!', 0.5, 0.32, '#fef08a');
    }
    if (this.save.level > prevLevel) {
      this.stage.spawnFloatingText(`🎉 CẤP ${this.save.level}!`, 0.5, 0.38, '#fef08a');
    }

    this.customerReactionTimer = 1.4;
    this.customerReactionPositive = result.isPass;
    this.coinsEarnedInShift += totalPay;
    this.ordersCompletedInShift += 1;
    this.tray = [];
    this.save = this.saveManager.save(this.save);

    const bonusDetail =
      totalPay > 0 || achCoins > 0
        ? ` (+${totalPay} Xu${result.tipCoins > 0 ? `, Tip ${result.tipCoins}` : ''}${
            result.comboBonusCoins > 0 ? `, Combo +${result.comboBonusCoins}` : ''
          }${achCoins > 0 ? `, 🏆 Thành tựu +${achCoins}` : ''})`
        : '';
    if (this.save.level > prevLevel) {
      const prevUnlockedCount = getUnlockedStations(prevLevel, false).length;
      const newUnlockedCount = getUnlockedStations(this.save.level, false).length;
      if (newUnlockedCount > prevUnlockedCount) {
        this.platform.happyTime(0.9);
      }
      this.renderStationTabs();
      this.showToast(`🎉 LÊN CẤP ${this.save.level}! ${result.feedbackText}${bonusDetail}`);
    } else {
      this.showToast(`${result.feedbackText}${bonusDetail}`);
    }

    this.renderTrayUI();
    this.updateTopHud();

    if (this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    } else {
      this.spawnNextCustomer();
    }
  }

  private syncSettingsControls(): void {
    const btnGraphics = document.getElementById('btn-toggle-graphics');
    const sliderSfx = document.getElementById('slider-sfx-vol') as HTMLInputElement | null;
    const valSfx = document.getElementById('val-sfx-vol');
    const sliderAmb = document.getElementById('slider-amb-vol') as HTMLInputElement | null;
    const valAmb = document.getElementById('val-amb-vol');

    if (btnGraphics) {
      btnGraphics.textContent = this.save.useWebpSprites
        ? '🖼️ Đồ Họa: 55 Ảnh WebP'
        : '🎨 Đồ Họa: Canvas Thủ Tục';
    }
    if (sliderSfx) sliderSfx.value = String(this.save.sfxVolume);
    if (valSfx) valSfx.textContent = `${this.save.sfxVolume}%`;
    if (sliderAmb) sliderAmb.value = String(this.save.ambienceVolume);
    if (valAmb) valAmb.textContent = `${this.save.ambienceVolume}%`;
  }

  private handleExportSaveCode(): void {
    const code = exportSaveCode(this.save);
    const inputEl = document.getElementById('input-save-code') as HTMLInputElement | null;
    if (inputEl) {
      inputEl.value = code;
      inputEl.select?.();
    }
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(code).then(
        () => this.showToast('📤 Đã sao chép mã lưu MAB1 vào bộ nhớ tạm!'),
        () => this.showToast('📤 Đã tạo mã lưu MAB1 trong ô bên dưới — hãy sao chép thủ công!')
      );
    } else {
      this.showToast('📤 Đã tạo mã lưu MAB1 trong ô bên dưới!');
    }
  }

  private handleImportSaveCode(): void {
    const inputEl = document.getElementById('input-save-code') as HTMLInputElement | null;
    const rawCode = inputEl ? inputEl.value : '';
    const imported = importSaveCode(rawCode);
    if (!imported) {
      this.showToast('⚠️ Mã lưu không hợp lệ hoặc bị hỏng chữ ký checksum!');
      return;
    }
    if (!DEV_SANDBOX_ENABLED) {
      imported.sandboxUnlockAll = false;
    }
    this.save = this.saveManager.save(imported);
    this.refreshCachedBonuses();
    this.audio.setEnabled(this.save.audioEnabled);
    this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
    this.audio.setSfxVolume(this.save.sfxVolume);
    this.audio.setAmbienceVolume(this.save.ambienceVolume);
    this.stage.setUseWebpSprites(this.save.useWebpSprites);

    const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
    if (!unlocked.includes(this.activeStation)) {
      this.activeStation = 'noodle';
    }
    this.tray = [];
    this.workspace.resetNoodle();
    this.workspace.resetGrill();
    this.workspace.resetFryer();
    this.workspace.resetDrink();
    this.wasGrillHeatedEnough = false;
    this.wasFryerHeatedEnough = false;
    this.lastBgHeatSignature = '';

    if (inputEl) inputEl.value = '';
    this.refreshNightQuests();
    this.spawnNextCustomer();
    this.renderStationTabs();
    this.renderActiveStationControls();
    this.updateTopHud();
    this.openShopModal();
    this.showToast(`📥 Khôi phục thành công: Đêm ${this.save.nightNumber} • Cấp ${this.save.level} • ${this.save.coins} Xu!`);
  }

  private openGuideModal(): void {
    if (this.shopModalOpen) {
      this.shopModalOpen = false;
      document.getElementById('shop-modal')?.classList.add('hidden');
    }
    this.guideModalOpen = true;
    this.platform.gameplayStop();
    document.getElementById('guide-modal')?.classList.remove('hidden');
  }

  private closeGuideModal(): void {
    this.guideModalOpen = false;
    document.getElementById('guide-modal')?.classList.add('hidden');
    if (!this.shopModalOpen && !this.shiftModalOpen) {
      this.platform.gameplayStart();
    }
  }

  private openShopModal(): void {
    if (this.guideModalOpen) {
      this.guideModalOpen = false;
      document.getElementById('guide-modal')?.classList.add('hidden');
    }
    this.shopModalOpen = true;
    this.resetConfirmArmed = false;
    const btnReset = document.getElementById('btn-reset-save');
    if (btnReset) btnReset.textContent = '🔄 Đặt Lại Tiến Trình Quán';
    this.syncSettingsControls();
    this.platform.gameplayStop();

    const modal = document.getElementById('shop-modal');
    const list = document.getElementById('shop-upgrades-list');
    const memList = document.getElementById('customer-memories-list');
    if (!modal || !list || !memList) return;

    const modalBox = modal.querySelector?.('.modal-box') as HTMLElement | null;
    const prevScrollTop = modalBox ? modalBox.scrollTop : 0;

    modal.classList.remove('hidden');
    list.innerHTML = '';

    for (const upg of DECOR_UPGRADES_CONFIG) {
      const owned = this.save.ownedUpgrades.includes(upg.id);
      const unlocked = this.save.level >= upg.unlockLevel || this.save.sandboxUnlockAll;
      const card = document.createElement('div');
      card.className = 'shop-card';

      const info = document.createElement('div');
      const titleEl = document.createElement('strong');
      titleEl.textContent = upg.name;
      const tagEl = document.createElement('span');
      tagEl.className = 'shop-tag';
      tagEl.textContent = upg.category === 'decor' ? 'Không Gian Lớp 2' : 'Thiết Bị Bếp';
      const descEl = document.createElement('p');
      descEl.textContent = upg.description;
      info.appendChild(titleEl);
      info.appendChild(document.createTextNode(' '));
      info.appendChild(tagEl);
      info.appendChild(descEl);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shop-buy-btn${owned ? ' owned' : ''}`;
      if (owned) {
        btn.textContent = 'Đã Trang Bị';
        btn.disabled = true;
      } else if (!unlocked) {
        btn.textContent = `Mở ở Cấp ${upg.unlockLevel}`;
        btn.disabled = true;
      } else {
        btn.textContent = `Mua ${upg.cost} Xu`;
        if (this.save.coins < upg.cost) {
          btn.className += ' unaffordable';
        }
        btn.addEventListener('click', () => {
          if (this.save.coins < upg.cost) {
            this.showToast('Chưa đủ Xu! Hãy phục vụ thêm vài lượt khách đêm nhé.');
            return;
          }
          this.save.coins -= upg.cost;
          this.save.ownedUpgrades.push(upg.id);
          this.save = this.saveManager.save(this.save);
          this.refreshCachedBonuses();
          const unlockedAchCoins = this.checkAndClaimAchievements(true);
          this.audio.playCoinChime(true);
          this.stage.emitBurstParticles('sparkle', 8, 0.5, 0.35, '#fde047');
          this.updateTopHud();
          this.renderStationTabs();
          this.renderTrayUI();
          if (unlockedAchCoins === 0) {
            this.showToast(`🏮 Đã trang bị ${upg.name}!`);
          }
          this.openShopModal();
        });
      }

      card.appendChild(info);
      card.appendChild(btn);
      list.appendChild(card);
    }

    const achHeading = document.getElementById('achievements-heading');
    const achList = document.getElementById('achievements-list');
    if (achHeading) {
      achHeading.textContent = `🏆 Thành Tựu Hẻm Nhỏ (${this.save.unlockedAchievements.length}/${ACHIEVEMENTS_CONFIG.length})`;
    }
    if (achList) {
      achList.innerHTML = '';
      const unlockedAchSet = new Set(this.save.unlockedAchievements);
      for (const ach of ACHIEVEMENTS_CONFIG) {
        const isUnlocked = unlockedAchSet.has(ach.id);
        const card = document.createElement('div');
        card.className = `achievement-card${isUnlocked ? ' unlocked' : ''}`;
        const title = document.createElement('strong');
        title.textContent = `${ach.icon} ${ach.title} ${isUnlocked ? '✅' : `(+${ach.rewardCoins} Xu)`}`;
        const desc = document.createElement('div');
        desc.textContent = ach.description;
        card.appendChild(title);
        card.appendChild(desc);
        achList.appendChild(card);
      }
    }

    memList.innerHTML = '';
    let totalMilestones = 0;
    let unlockedMilestonesCount = 0;
    for (const cust of CUSTOMERS_STORY_CONFIG) {
      const visits = this.save.customerVisits[cust.id] ?? 0;
      totalMilestones += cust.storyMilestones.length;
      unlockedMilestonesCount += cust.storyMilestones.filter((m) => visits >= m.visitsRequired).length;
    }
    const summaryEl = document.createElement('div');
    summaryEl.className = 'memory-summary-badge';
    summaryEl.textContent = `✨ Tiến độ Ký Ức Hẻm Đêm: ${unlockedMilestonesCount}/${totalMilestones} câu chuyện đã mở`;
    memList.appendChild(summaryEl);

    for (const cust of CUSTOMERS_STORY_CONFIG) {
      const visits = this.save.customerVisits[cust.id] ?? 0;
      const perfects = this.save.customerPerfects[cust.id] ?? 0;
      const maxReq = cust.storyMilestones[cust.storyMilestones.length - 1]?.visitsRequired ?? 8;
      const pct = Math.min(100, Math.round((visits / maxReq) * 100));

      const row = document.createElement('div');
      row.className = 'memory-card';

      const headLine = document.createElement('div');
      const nameStrong = document.createElement('strong');
      nameStrong.textContent = cust.name;
      headLine.appendChild(nameStrong);
      headLine.appendChild(
        document.createTextNode(` (${cust.roleTitle}) — Ghé: ${visits} lần • Hoàn hảo: ${perfects}`)
      );

      const favLine = document.createElement('div');
      favLine.style.fontSize = '11.5px';
      favLine.style.color = '#d6c5b3';
      favLine.style.marginTop = '2px';
      favLine.textContent = `🍽️ Món tủ: ${cust.favoriteDishLabel}`;

      const barTrack = document.createElement('div');
      barTrack.className = 'memory-progress-track';
      const barFill = document.createElement('div');
      barFill.className = 'memory-progress-fill';
      barFill.style.width = `${pct}%`;
      barTrack.appendChild(barFill);

      const noteBox = document.createElement('div');
      noteBox.className = 'memory-note';
      const unlockedList = cust.storyMilestones.filter((m) => visits >= m.visitsRequired);
      for (const m of unlockedList) {
        const p = document.createElement('div');
        p.textContent = `• [Mốc ${m.visitsRequired} lần] ${m.memoryNote}`;
        noteBox.appendChild(p);
      }
      const nextMilestone = cust.storyMilestones.find((m) => visits < m.visitsRequired);
      const hintLine = document.createElement('div');
      hintLine.textContent = nextMilestone
        ? `🔒 Còn ${nextMilestone.visitsRequired - visits} lần phục vụ đạt chuẩn để mở tâm sự mới...`
        : '🌟 Đã mở trọn vẹn ký ức thân thiết!';
      noteBox.appendChild(hintLine);

      row.appendChild(headLine);
      row.appendChild(favLine);
      row.appendChild(barTrack);
      row.appendChild(noteBox);
      memList.appendChild(row);
    }

    if (modalBox && prevScrollTop > 0) {
      modalBox.scrollTop = prevScrollTop;
    }
  }

  private closeShopModal(): void {
    this.shopModalOpen = false;
    this.resetConfirmArmed = false;
    document.getElementById('shop-modal')?.classList.add('hidden');
    if (!this.shiftModalOpen && !this.guideModalOpen) {
      this.platform.gameplayStart();
    }
  }

  private openEndOfNightModal(): void {
    this.shiftModalOpen = true;
    this.rewardClaimedThisShift = false;
    this.rewardRequestPending = false;
    this.platform.gameplayStop();

    const isNewRecord = this.coinsEarnedInShift > 0 && this.coinsEarnedInShift > this.save.bestShiftCoins;
    if (isNewRecord) {
      this.save.bestShiftCoins = this.coinsEarnedInShift;
      this.save = this.saveManager.save(this.save);
      this.platform.happyTime(0.95);
    }

    const modal = document.getElementById('shift-summary-modal');
    const summaryEl = document.getElementById('shift-summary-text');
    const statsGrid = document.getElementById('shift-stats-grid');
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (!modal || !summaryEl) return;

    const recordNote = isNewRecord ? ' 🏆 KỶ LỤC CA ĐÊM MỚI!' : '';
    summaryEl.textContent = `Khép lại Đêm thứ ${this.save.nightNumber} lúc 02:00 sáng! Bạn đã thu được ${this.coinsEarnedInShift} Xu ấm áp giữa đêm mưa.${recordNote}`;
    if (statsGrid) {
      statsGrid.innerHTML = '';
      const statCards: readonly [string, string][] = [
        ['🍜 Khách hài lòng', `${this.servedPassInShift}/${ORDERS_PER_NIGHT_SHIFT} lượt (${this.perfectInShift} hoàn hảo)`],
        ['🪙 Tiền Tip & Chuỗi', `+${this.tipsInShift} Xu (Chuỗi max: ${this.save.bestStreak})`],
        ['✨ Thưởng Combo & Mưa', `+${this.comboBonusInShift} Xu`],
        ['🏆 Kỷ lục doanh thu ca', `${this.save.bestShiftCoins} Xu`]
      ];
      for (const [k, v] of statCards) {
        const box = document.createElement('div');
        box.className = 'shift-stat-card';
        box.appendChild(document.createTextNode(k));
        const val = document.createElement('strong');
        val.textContent = v;
        box.appendChild(val);
        statsGrid.appendChild(box);
      }
    }
    if (btnReward) {
      btnReward.disabled = this.coinsEarnedInShift <= 0;
      btnReward.textContent = `🎁 Thưởng Nhân Đôi Ca Đêm (+${this.coinsEarnedInShift} Xu)`;
    }
    modal.classList.remove('hidden');
  }

  private async handleClaimDoubleShiftReward(): Promise<void> {
    if (this.rewardClaimedThisShift || this.rewardRequestPending || this.coinsEarnedInShift <= 0) {
      return;
    }
    this.rewardRequestPending = true;
    const rewardSnapshot = this.coinsEarnedInShift;
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (btnReward) {
      btnReward.disabled = true;
      btnReward.textContent = '⏳ Đang mở thưởng ca đêm...';
    }
    try {
      const ok = await this.platform.requestRewardedBreak(
        () => this.audio.suspendForBackground(),
        () => this.audio.resumeFromBackground(),
        false
      );
      if (ok) {
        this.rewardClaimedThisShift = true;
        this.save.coins += rewardSnapshot;
        if (rewardSnapshot * 2 > this.save.bestShiftCoins) {
          this.save.bestShiftCoins = rewardSnapshot * 2;
        }
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        if (btnReward) {
          btnReward.disabled = true;
          btnReward.textContent = '✅ Đã Nhận Thưởng x2 Ca Đêm!';
        }
      } else if (btnReward) {
        btnReward.disabled = false;
        btnReward.textContent = `🎁 Thử Lại Thưởng x2 (+${rewardSnapshot} Xu)`;
      }
    } finally {
      this.rewardRequestPending = false;
    }
  }

  private startNextNightShift(): void {
    if (this.rewardRequestPending) return;
    this.shiftModalOpen = false;
    document.getElementById('shift-summary-modal')?.classList.add('hidden');
    this.save.nightNumber += 1;
    this.ordersCompletedInShift = 0;
    this.coinsEarnedInShift = 0;
    this.servedPassInShift = 0;
    this.perfectInShift = 0;
    this.tipsInShift = 0;
    this.comboBonusInShift = 0;
    // Dọn sạch mặt bếp và khay cũ trước khi mở cửa ca đêm tiếp theo (17:30)
    this.tray = [];
    this.workspace.resetNoodle();
    this.workspace.resetGrill();
    this.workspace.resetFryer();
    this.workspace.resetDrink();
    this.wasGrillHeatedEnough = false;
    this.wasFryerHeatedEnough = false;
    this.lastBgHeatSignature = '';
    this.save = this.saveManager.save(this.save);
    this.checkAndClaimAchievements(true);
    this.refreshNightQuests();
    this.spawnNextCustomer();
    this.renderStationTabs();
    this.renderActiveStationControls();
    this.updateTopHud();
    this.platform.gameplayStart();
  }

  private updateTopHud(): void {
    const coinsEl = document.getElementById('hud-coins');
    const levelEl = document.getElementById('hud-level');
    const clockEl = document.getElementById('hud-night-clock');
    const btnAudio = document.getElementById('btn-audio-toggle');
    const btnAmbience = document.getElementById('btn-ambience-toggle');
    const btnSandbox = document.getElementById('btn-sandbox-toggle');

    if (coinsEl) {
      const streakSuffix = this.save.currentStreak >= 2 ? ` • 🔥x${this.save.currentStreak}` : '';
      coinsEl.textContent = `🪙 ${this.save.coins} Xu${streakSuffix}`;
    }
    if (levelEl) {
      const nextXp = getNextLevelXp(this.save.level);
      levelEl.textContent = `⭐ Cấp ${this.save.level} (${this.save.xp}/${nextXp} XP)`;
    }
    if (clockEl) {
      const prog = this.ordersCompletedInShift / ORDERS_PER_NIGHT_SHIFT;
      const totalMinutes = Math.round(17 * 60 + 30 + prog * 510);
      const hh = Math.floor(totalMinutes / 60) % 24;
      const mm = totalMinutes % 60;
      const weatherIcon = this.isRainstormRush()
        ? '⛈️ Mưa Rào +15% •'
        : prog < 0.3
        ? '🌆'
        : prog >= 0.72
        ? '🌫️'
        : '🌧️';
      clockEl.textContent = `${weatherIcon} Đêm ${this.save.nightNumber} • ${String(hh).padStart(
        2,
        '0'
      )}:${String(mm).padStart(2, '0')}`;
    }
    if (btnAudio) {
      btnAudio.textContent = this.save.audioEnabled ? '🔊 ASMR: Bật' : '🔇 ASMR: Tắt';
    }
    if (btnAmbience) {
      btnAmbience.textContent = this.save.ambienceEnabled ? '🌧️ Mưa & Lo-Fi: Bật' : '🌧️ Mưa & Lo-Fi: Tắt';
    }
    if (btnSandbox) {
      btnSandbox.textContent = this.save.sandboxUnlockAll
        ? '🔓 Đang Mở Đủ 4 Trạm'
        : '🧪 Thử Đủ 4 Trạm (Lv.12)';
    }
  }

  private showToast(msg: string): void {
    const el = document.getElementById('toast-banner');
    if (!el) return;
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
    }
    el.textContent = msg;
    el.classList.add('visible');
    this.toastTimeoutId = window.setTimeout(() => {
      el.classList.remove('visible');
      this.toastTimeoutId = null;
    }, 2800);
  }

  private loop(nowMs: number): void {
    if (typeof document !== 'undefined' && document.hidden) {
      this.lastFrameTime = nowMs;
      requestAnimationFrame((next) => this.loop(next));
      return;
    }

    const rawDt = (nowMs - this.lastFrameTime) / 1000;
    this.lastFrameTime = nowMs;
    const dt = clampDeltaTime(rawDt);

    const bonuses = this.cachedBonuses;
    if (!this.shopModalOpen && !this.shiftModalOpen && !this.guideModalOpen) {
      const stepEvt = this.workspace.stepAnimationsAndHeatWithEvents(
        dt,
        bonuses.autoLiftFryer,
        bonuses.goldenZoneBonus
      );
      const autoLifted = stepEvt.autoLiftedFryer;
      if (stepEvt.grillEnteredGolden) {
        this.stage.emitBurstParticles('sparkle', 6, 0.5, 0.75, '#fde047');
        this.audio.playGoldenDing();
        this.platform.triggerHaptic('light');
      }
      if (stepEvt.fryerEnteredGolden) {
        this.stage.emitBurstParticles('sparkle', 6, 0.5, 0.74, '#fde047');
        this.audio.playGoldenDing();
        this.platform.triggerHaptic('light');
      }

      const grillHeated =
        this.workspace.grill.sideAHeat >= 25 || this.workspace.grill.sideBHeat >= 25;
      if (grillHeated !== this.wasGrillHeatedEnough) {
        this.wasGrillHeatedEnough = grillHeated;
        if (this.activeStation === 'grill') {
          this.renderActiveStationControls();
        }
      }

      const fryerHeated = this.workspace.fryer.fryHeat >= 25;
      if (fryerHeated !== this.wasFryerHeatedEnough) {
        this.wasFryerHeatedEnough = fryerHeated;
        if (this.activeStation === 'fryer') {
          this.renderActiveStationControls();
        }
      }

      if (autoLifted) {
        this.audio.playTapPlop(720);
        this.renderActiveStationControls();
        this.showToast('⏱️ Giỏ Chiên Tự Nảy đã vớt món đúng độ vàng giòn 82%!');
      }

      // Cập nhật nhãn báo trạng thái nấu nền (đang nướng / vàng giòn / sắp cháy) trên thanh Tab khi đổi trạng thái
      const gBadge = this.getStationHeatBadge('grill', bonuses.goldenZoneBonus).suffix;
      const fBadge = this.getStationHeatBadge('fryer', bonuses.goldenZoneBonus).suffix;
      const heatSig = `${gBadge}|${fBadge}`;
      if (heatSig !== this.lastBgHeatSignature) {
        this.lastBgHeatSignature = heatSig;
        this.renderStationTabs();
      }
      if (this.activeStation === 'grill' || this.activeStation === 'fryer') {
        this.updateStationHintBar();
      }

      if (this.currentOrder) {
        this.currentOrder.remainingPatienceSec = Math.max(
          0,
          this.currentOrder.remainingPatienceSec - dt
        );
        const patFill = this.cachedPatienceFillEl;
        if (patFill && this.currentOrder.maxPatienceSec > 0) {
          const pct = Math.round(
            (this.currentOrder.remainingPatienceSec / this.currentOrder.maxPatienceSec) * 100
          );
          if (pct !== this.lastPatiencePct) {
            this.lastPatiencePct = pct;
            patFill.style.width = `${pct}%`;
            patFill.style.backgroundColor =
              pct > 50 ? '#22c55e' : pct > 25 ? '#f59e0b' : '#ef4444';
          }
        }
        if (this.currentOrder.remainingPatienceSec <= 0) {
          this.handleCustomerWalkOutTimeout();
        }
      }
    }

    if (this.customerReactionTimer > 0) {
      this.customerReactionTimer = Math.max(0, this.customerReactionTimer - dt);
    }

    this.stage.updateAndRender(dt, {
      activeStation: this.activeStation,
      shiftProgress01: this.ordersCompletedInShift / ORDERS_PER_NIGHT_SHIFT,
      currentOrder: this.currentOrder,
      ownedUpgrades: this.save.ownedUpgrades,
      workspace: this.workspace,
      customerReactionTimer: this.customerReactionTimer,
      customerReactionPositive: this.customerReactionPositive,
      audioEnabled: this.save.audioEnabled,
      goldenZoneBonus: bonuses.goldenZoneBonus,
      isRainstormRush: this.isRainstormRush()
    });

    requestAnimationFrame((next) => this.loop(next));
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    new MidnightAlleyGameApp();
    // Đăng ký PWA Service Worker offline khi chạy web độc lập (bỏ qua file:// và iframe cổng game)
    const isPortalIframe = Boolean(window.PokiSDK || window.CrazyGames);
    const canRegisterSw =
      !isPortalIframe &&
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' || window.location.hostname === 'localhost');
    if (canRegisterSw) {
      void navigator.serviceWorker.register('./sw.js').catch(() => {
        // Bỏ qua êm ái nếu trình duyệt chặn Service Worker
      });
    }
  });
}

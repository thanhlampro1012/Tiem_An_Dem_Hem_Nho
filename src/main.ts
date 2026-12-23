import './styles/app.css';
import { openRecipePicker } from './stations/RecipePicker.ts';
import { ProceduralAsmrAudio } from './audio/ProceduralAsmrAudio.ts';
import { getNextTalkIndex, hasKeepsake, KEEPSAKES, MAX_TALKS_PER_NIGHT } from './data/Conversations.ts';
import { CUSTOMERS_STORY_CONFIG } from './data/CustomersStoryConfig.ts';
import {
  DECOR_UPGRADES_CONFIG,
  HELPER_UPGRADE_COSTS,
  isSandboxToggleAvailable
} from './data/DecorUpgradesConfig.ts';
import {
  cleanDiaryNote,
  createDiaryNight,
  DIARY_GUESTS,
  DIARY_MAX_NIGHTS,
  dishCodeOf,
  getShortGuestName,
  writeDiaryLines
} from './data/Diary.ts';
import { formatMoney } from './data/DishNames.ts';
import {
  applyStaticDomLanguage,
  localizeAchievement,
  localizeDecor,
  localizeQuestTitle,
  localizeStationName,
  t
} from './data/I18n.ts';
import {
  computeDailySpecialBonus,
  getNightEventForNight,
  pickDailySpecialStation
} from './data/NightEventsConfig.ts';
import { isCustomerFavoriteDish } from './data/Regulars.ts';
import { renderDiaryPage, renderShopModalContent } from './ui/ShopAndModalsUI.ts';
import { Shutter } from './ui/Shutter.ts';
import { TalkPanel } from './ui/TalkPanel.ts';
import { STATIONS_META } from './data/RecipesConfig.ts';
import { Bistro3DGame } from './engine3d/Bistro3DGame.ts';
import type {
  ActionPromptState,
  CounterPrepState,
  HeldDishItem,
  OrderTicketSummary,
  StationHudStatus,
  TableOutcomeEvent,
  TalkStartEvent
} from './engine3d/Bistro3DGame.ts';
import { PlatformBridge } from './platform/PlatformBridge.ts';
import {
  advanceNightQuests,
  computeLevelFromXp,
  computeUpgradeBonuses,
  evaluateNewAchievements,
  generateNightQuests,
  getNextLevelXp,
  getUnlockedStations
} from './state/GameCore.ts';
import {
  exportSaveCode,
  importSaveCode,
  SaveManager
} from './state/SaveManager.ts';
import type {
  BistroThemeId,
  DiaryNight,
  NightQuest,
  PerfPresetId,
  RadioChannelId,
  SaveDataV1,
  StationId
} from './types/game.ts';

const RADIO_CHANNELS: readonly RadioChannelId[] = ['rain_night', 'old_street', 'acoustic_wood'];
const BISTRO_THEMES: readonly BistroThemeId[] = ['warm_alley', 'crimson_festival', 'indigo_rain'];

const ORDERS_PER_NIGHT_SHIFT = 8;
const DPR_STEPS: readonly number[] = [2, 1.5, 1, 0.75];

const STATION_LABELS_VI: Record<StationId, string> = {
  noodle: 'Mì',
  grill: 'Nướng',
  fryer: 'Chiên',
  drink: 'Nước'
};

const STATION_LABELS_EN: Record<StationId, string> = {
  noodle: 'Noodles',
  grill: 'Grill',
  fryer: 'Fryer',
  drink: 'Drinks'
};

type ShopTabId = 'diary' | 'memories' | 'upgrades' | 'catalog' | 'ach' | 'perf';
const SHOP_TABS: readonly ShopTabId[] = ['diary', 'memories', 'upgrades', 'catalog', 'ach', 'perf'];

const SHORTCUTS: readonly (readonly [string, string, string])[] = [
  ['W A S D', 'Đi lại', 'Walk'],
  ['E', 'Nấu, giao, dọn, nói chuyện', 'Cook, serve, clear, talk'],
  ['Shift', 'Chạy', 'Run'],
  ['G', 'Tự chọn món', 'Choose a dish'],
  ['X', 'Bỏ món đang cầm', 'Throw away what you hold'],
  ['V', 'Đổi góc nhìn', 'Change the view'],
  ['B', 'Mở sổ quán', 'Open the shop book'],
  ['M', 'Tắt mở âm thanh', 'Sound on or off'],
  ['P', 'Chụp hình', 'Take a photo'],
  ['Esc', 'Quay lại', 'Go back']
];

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export class MidnightAlley3DApp {
  private saveManager = new SaveManager();
  private save: SaveDataV1;
  private audio: ProceduralAsmrAudio;
  private platform = new PlatformBridge();
  private bistro3d: Bistro3DGame | null = null;

  private nightQuests: NightQuest[] = [];
  private quickStationRefs = new Map<StationId, { btn: HTMLButtonElement; badge: HTMLSpanElement }>();
  private lastStationStatuses: readonly StationHudStatus[] = [];
  private ordersCompletedInShift = 0;
  private coinsEarnedInShift = 0;
  private servedPassInShift = 0;
  private perfectInShift = 0;
  private tipsInShift = 0;
  private shiftCurrentStreak = 0;
  private dailySpecialStation: StationId = 'noodle';

  private shiftModalOpen = false;
  private shopModalOpen = false;
  private guideModalOpen = false;
  private recipePicker = document.getElementById('recipe-picker') as HTMLDialogElement | null;
  private readonly talkPanel = new TalkPanel();
  private readonly shutter: Shutter;
  private shopTab: ShopTabId = 'diary';
  private tonight: DiaryNight;
  private talksTonight = 0;
  private readonly talkedAtTable = new Map<string, number>();
  private pendingKeepsakeId: string | null = null;
  private walkOutHintShown = false;
  private readonly toastQueue: string[] = [];
  private readonly ticketCards = new Map<string, HTMLButtonElement>();
  private rewardClaimedThisShift = false;
  private rewardRequestPending = false;
  private resetConfirmArmed = false;
  private streetViewMode = true;
  private photoMode = false;
  private counterModeActive = false;
  private toastTimeoutId: number | null = null;
  private whisperTimeoutId: number | null = null;
  private activePressedButton: HTMLElement | null = null;
  private lastFocusedBeforeModal: HTMLElement | null = null;
  private onboardingStep = 0;
  private endlessMode = false;
  private endlessServedInRun = 0;
  private endlessCoinsInRun = 0;
  private lastSummaryWasEndless = false;
  private cleanupFocusLifecycle: (() => void) | null = null;
  private cleanupBackButton: (() => void) | null = null;
  private eventCleanups: (() => void)[] = [];
  private isPointerLockedUi = false;

  constructor() {
    this.save = this.saveManager.load();
    const allowSandbox = isSandboxToggleAvailable(this.save.level);
    if (!allowSandbox && this.save.sandboxUnlockAll) {
      this.save.sandboxUnlockAll = false;
      this.save = this.saveManager.save(this.save);
    }

    this.audio = new ProceduralAsmrAudio(
      this.save.audioEnabled,
      this.save.ambienceEnabled,
      this.save.sfxVolume,
      this.save.ambienceVolume
    );
    this.audio.setRadioChannel(this.save.radioChannel);
    this.rollDailySpecialStation();

    this.tonight = createDiaryNight(this.save.nightNumber, getNightEventForNight(this.save.nightNumber).id);
    this.shutter = new Shutter({
      onOpened: () => this.handleShutterOpened(),
      onRattle: (k) => this.audio.playShutterSlat(k),
      onSlam: () => this.audio.playShutterSlam()
    });

    this.applyDomLowEndMode();
    applyStaticDomLanguage(this.save.language);
    if (typeof document !== 'undefined' && document.body?.classList) {
      if (this.streetViewMode) document.body.classList.add('overview-mode');
      else document.body.classList.remove('overview-mode');
    }
    const initCamBtn = document.getElementById('btn-toggle-cam-view');
    if (initCamBtn) {
      initCamBtn.textContent = t(this.save.language, this.streetViewMode ? 'hud_first_person' : 'hud_overview');
    }
    this.init3DViewport();
    this.bindGlobalEvents();
    this.bindTouchJoystick();
    this.cleanupFocusLifecycle = this.platform.bindFocusLifecycle(
      () => this.audio.suspendForBackground(),
      () => this.audio.resumeFromBackground()
    );
    this.cleanupBackButton = this.platform.bindHardwareBackButton(() => this.handleHardwareBack());

    void this.platform.init().finally(() => {
      if (!this.isPlayBlocked()) this.platform.gameplayStart();
    });
    this.setShellInert(true);
    this.renderShortcuts();
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.renderHeldDishesBar([], this.bistro3d?.getMaxCarry() ?? 2);
    this.syncSettingsControls();
    this.updateOnboardingPill();
    this.updateTopHud();

  }

  private getStationName(stationId: StationId): string {
    const meta = STATIONS_META.find((m) => m.id === stationId);
    return localizeStationName(stationId, meta?.name ?? '', this.save.language);
  }

  private getStationLabel(stationId: StationId): string {
    return this.save.language === 'en' ? STATION_LABELS_EN[stationId] : STATION_LABELS_VI[stationId];
  }

  private isAlleyFeastActiveNow(): boolean {
    return !this.endlessMode && this.save.alleyFeastActiveNight === this.save.nightNumber;
  }

  private isAnyModalOpen(): boolean {
    return Boolean(this.recipePicker?.open) || this.shopModalOpen || this.shiftModalOpen || this.guideModalOpen;
  }

  /** Cửa còn đóng, đang mở sổ hay đang nói chuyện thì chưa tính là đang bán. */
  private isPlayBlocked(): boolean {
    return this.isAnyModalOpen() || this.shutter.isClosed() || this.talkPanel.isOpen();
  }

  private resumePlayIfClear(): void {
    if (!this.isPlayBlocked()) this.platform.gameplayStart();
  }

  /** Lúc cửa đóng hoặc đang trò chuyện, phím Tab không được lọt xuống nút phía sau. */
  private setShellInert(inert: boolean): void {
    const shell = document.getElementById('app-shell');
    if (shell) shell.inert = inert;
  }

  private handleShutterOpened(): void {
    this.markUserInteracted();
    this.setShellInert(false);
    this.updateOnboardingPill();
    this.resumePlayIfClear();
  }

  private syncShutterNote(): void {
    const ev = getNightEventForNight(this.save.nightNumber);
    const lang = this.save.language;
    const night = document.getElementById('shutter-night');
    if (night) night.textContent = `${t(lang, 'shutter_day')} ${this.save.nightNumber}`;
    const weather = document.getElementById('shutter-weather');
    if (weather) weather.textContent = lang === 'en' ? ev.descEn : ev.descVi;
  }

  private resetShiftCounters(): void {
    this.ordersCompletedInShift = 0;
    this.coinsEarnedInShift = 0;
    this.servedPassInShift = 0;
    this.perfectInShift = 0;
    this.tipsInShift = 0;
    this.shiftCurrentStreak = 0;
    this.endlessServedInRun = 0;
    this.endlessCoinsInRun = 0;
    this.talksTonight = 0;
    this.talkedAtTable.clear();
    this.tonight = createDiaryNight(this.save.nightNumber, getNightEventForNight(this.save.nightNumber).id);
  }

  private getPendingTalk(customerId: string): number {
    if (this.talksTonight >= MAX_TALKS_PER_NIGHT) return -1;
    // Đêm đầu để người chơi quen tay với hai khách trước đã.
    if (this.save.nightNumber === 1 && this.ordersCompletedInShift < 2) return -1;
    const visits = (this.save.customerVisits[customerId] ?? 0) + 1;
    return getNextTalkIndex(this.save.talkLog, customerId, visits) ?? -1;
  }

  private handleTalkStart(evt: TalkStartEvent): void {
    const { customerId } = evt;
    const pan = Math.max(-0.82, Math.min(0.82, evt.worldX / 8.2));
    this.dismissTransientBanners();
    const opened = this.talkPanel.open({
      customerId,
      talkIndex: evt.talkIndex,
      talkLog: this.save.talkLog,
      lang: this.save.language,
      onSound: (sound) => {
        if (sound === 'clap') this.audio.playBambooClap(pan);
        else if (sound === 'guitar') this.audio.playGuitarSerenade(pan);
      },
      onFinished: (pick) => {
        this.save.talkLog[customerId] = `${this.save.talkLog[customerId] ?? ''}${pick}`;
        this.talksTonight += 1;
        this.talkedAtTable.set(customerId, evt.talkIndex + 1);
        this.save.xp += 12;
        this.save = this.saveManager.save(this.save);
        if (hasKeepsake(this.save.talkLog, customerId)) this.pendingKeepsakeId = customerId;
      },
      onClosed: () => {
        this.setShellInert(false);
        this.bistro3d?.endTalk();
        this.resumePlayIfClear();
        const gift = KEEPSAKES.find((k) => k.customerId === this.pendingKeepsakeId);
        this.pendingKeepsakeId = null;
        if (gift) {
          this.bistro3d?.syncUpgradesAndUnlocks();
          const lang = this.save.language;
          this.showToast(`${t(lang, 'keepsake_new')} ${lowerFirst(lang === 'en' ? gift.en.name : gift.vi.name)}.`);
        }
      }
    });
    if (!opened) {
      this.bistro3d?.endTalk();
      return;
    }
    this.setShellInert(true);
    this.platform.gameplayStop();
  }

  private rollDailySpecialStation(): void {
    const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
    this.dailySpecialStation = pickDailySpecialStation(this.save.nightNumber, unlocked);
  }

  private addManagedListener(
    target: { addEventListener: Function; removeEventListener?: Function } | null | undefined,
    evt: string,
    fn: EventListenerOrEventListenerObject,
    opts?: AddEventListenerOptions | boolean
  ): void {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(evt, fn, opts);
    if (typeof target.removeEventListener === 'function') {
      this.eventCleanups.push(() => target.removeEventListener!(evt, fn, opts));
    }
  }

  private handleHardwareBack(): void {
    const menu = document.getElementById('game-menu') as HTMLDetailsElement | null;
    if (this.talkPanel.isOpen()) {
      this.talkPanel.close();
      return;
    }
    if (menu?.open) {
      menu.open = false;
      return;
    }
    if (this.recipePicker?.open) {
      if (typeof this.recipePicker.close === 'function') {
        this.recipePicker.close();
      } else {
        this.recipePicker.removeAttribute('open');
        this.resumePlayIfClear();
      }
      return;
    }
    if (this.counterModeActive) {
      this.bistro3d?.exitCounterMode();
      return;
    }
    if (this.photoMode) {
      this.setPhotoMode(false);
      return;
    }
    if (this.guideModalOpen) {
      this.closeGuideModal();
      return;
    }
    if (this.shopModalOpen) {
      this.closeShopModal();
    }
  }

  private captureModalFocusOrigin(): void {
    if (typeof document === 'undefined') return;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body) {
      this.lastFocusedBeforeModal = active;
    }
  }

  private focusFirstInModal(modalEl: HTMLElement | null): void {
    if (!modalEl || typeof modalEl.querySelector !== 'function') return;
    const first = modalEl.querySelector('button:not([disabled]), [href], input:not([disabled]), select:not([disabled])') as HTMLElement | null;
    first?.focus?.();
  }

  private restoreFocusAfterModal(): void {
    const target = this.lastFocusedBeforeModal;
    this.lastFocusedBeforeModal = null;
    target?.focus?.();
  }

  private trapFocusInOpenModal(evt: KeyboardEvent): void {
    if (evt.key !== 'Tab') return;
    const activeModalId = this.shiftModalOpen
      ? 'shift-summary-modal'
      : this.shopModalOpen
        ? 'shop-modal'
        : this.guideModalOpen
          ? 'guide-modal'
          : this.talkPanel.isOpen()
            ? 'talk-panel'
            : null;
    if (!activeModalId) return;
    const modal = document.getElementById(activeModalId);
    if (!modal || typeof modal.querySelectorAll !== 'function') return;
    const nodes = Array.from(
      modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), summary')
    ) as HTMLElement[];
    const focusables = nodes.filter((el) => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    if (!active || !modal.contains?.(active)) {
      evt.preventDefault();
      (evt.shiftKey ? last : first).focus?.();
      return;
    }
    if (evt.shiftKey && active === first) {
      evt.preventDefault();
      last.focus?.();
    } else if (!evt.shiftKey && active === last) {
      evt.preventDefault();
      first.focus?.();
    }
  }

  private init3DViewport(): void {
    const viewport = document.getElementById('bistro-3d-viewport');
    const overlay = document.getElementById('world-overlay-layer');
    if (!viewport || !overlay) return;

    try {
      this.bistro3d = new Bistro3DGame(viewport, overlay, this.audio, this.platform, {
        getSave: () => this.save,
        isPaused: () => this.isAnyModalOpen() || this.shutter.isClosed(),
        getPendingTalk: (customerId) => this.getPendingTalk(customerId),
        onTalkStart: (evt) => this.handleTalkStart(evt),
        isRainstormRush: () => this.isRainstormRush(),
        isEndlessMode: () => this.endlessMode,
        isAlleyFeastActive: () => this.isAlleyFeastActiveNow(),
        onRequestOpenRecipePicker: () => this.openRecipeDialogSafely(),
        getOrdersCompletedInShift: () => this.ordersCompletedInShift,
        getOrdersPerShift: () => ORDERS_PER_NIGHT_SHIFT,
        getShiftStreak: () => this.shiftCurrentStreak,
        getDailySpecialStation: () => this.getCurrentSpecialStation(),
        onOrderOutcome: (evt) => this.handleOrderOutcome(evt),
        onDishServedToTable: () => {
          if (!this.save.onboardingDone && this.onboardingStep < 2) {
            this.onboardingStep = 2;
            this.updateOnboardingPill();
          }
        },
        onWalkOut: (customerId) => this.handleCustomerWalkOut(customerId),
        onToast: (msg) => this.showToast(msg),
        onHeldChanged: (held, maxCarry) => {
          this.renderHeldDishesBar(held, maxCarry);
          if (!this.save.onboardingDone && held.length > 0 && this.onboardingStep === 0) {
            this.onboardingStep = 1;
            this.updateOnboardingPill();
          }
        },
        onFirstInteract: () => this.markUserInteracted(),
        onCustomerWhisper: (speaker, _role, line) => this.showCustomerWhisper(speaker, line),
        onActionPromptChanged: (prompt) => this.renderActionPrompt(prompt),
        onCounterPrepChanged: (prep) => this.renderCounterPrepBar(prep),
        onPointerLockChanged: (locked) => {
          this.isPointerLockedUi = locked;
          const btn = document.getElementById('btn-lock-mouse');
          if (btn) btn.textContent = t(this.save.language, locked ? 'hud_unlock_mouse' : 'hud_lock_mouse');
        },
        onOrderTicketsChanged: (tickets) => this.renderOrderTicketsRail(tickets),
        onStationStatusChanged: (statuses) => this.updateQuickStationBadges(statuses),
        onKitchenBonus: (coins, xp, reason) => this.handleKitchenBonus(coins, xp, reason)
      });
    } catch {
      const card = document.createElement('div');
      card.className = 'webgl-fallback-card';
      const title = document.createElement('strong');
      title.textContent = 'Máy này chưa mở được hình 3D';
      const desc = document.createElement('p');
      desc.textContent =
        'Thử mở bằng Chrome, Edge hoặc Safari bản mới. Nếu vẫn không được, vào cài đặt trình duyệt và bật tăng tốc phần cứng.';
      card.appendChild(title);
      card.appendChild(desc);
      viewport.appendChild(card);
    }
  }

  private markUserInteracted(): void {
    this.audio.unlockOnUserGesture();
  }

  private applyDomLowEndMode(): void {
    const shell = document.getElementById('app-shell');
    const isLow = this.save.perfPreset === 'low';
    if (shell) {
      if (isLow) shell.classList.add('low-end-mode');
      else shell.classList.remove('low-end-mode');
    }
    if (typeof document !== 'undefined' && document.body?.classList) {
      if (isLow) document.body.classList.add('low-end-mode');
      else document.body.classList.remove('low-end-mode');
    }
    const fpsEl = document.getElementById('fps-hud-badge');
    if (fpsEl) {
      fpsEl.style.display = this.save.showFpsHud ? 'inline-flex' : 'none';
    }
  }

  private clearActivePointerPress(): void {
    if (this.activePressedButton) {
      this.activePressedButton.classList.remove('is-pressing');
      this.activePressedButton = null;
    }
  }

  private bindTouchJoystick(): void {
    const zone = document.getElementById('touch-joystick-zone');
    const knob = document.getElementById('touch-joystick-knob');
    if (!zone || !knob) return;

    let activePointerId: number | null = null;
    const maxRadius = 34;

    const resetKnob = (): void => {
      activePointerId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.bistro3d?.setJoystickVector(0, 0);
    };

    const updateFromClientPos = (clientX: number, clientY: number): void => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxRadius);
      const nx = dist > 2 ? (dx / dist) * (clamped / maxRadius) : 0;
      const ny = dist > 2 ? (dy / dist) * (clamped / maxRadius) : 0;
      knob.style.transform = `translate(${Math.round(nx * maxRadius)}px, ${Math.round(ny * maxRadius)}px)`;
      this.bistro3d?.setJoystickVector(nx, ny);
    };

    this.addManagedListener(zone, 'pointerdown', (e) => {
      const evt = e as PointerEvent;
      evt.stopPropagation();
      this.markUserInteracted();
      activePointerId = evt.pointerId;
      zone.setPointerCapture?.(evt.pointerId);
      updateFromClientPos(evt.clientX, evt.clientY);
    });

    this.addManagedListener(zone, 'pointermove', (e) => {
      const evt = e as PointerEvent;
      if (activePointerId === null || evt.pointerId !== activePointerId) return;
      updateFromClientPos(evt.clientX, evt.clientY);
    });

    this.addManagedListener(zone, 'pointerup', (e) => {
      const evt = e as PointerEvent;
      if (evt.pointerId === activePointerId) resetKnob();
    });
    this.addManagedListener(zone, 'pointercancel', () => resetKnob());
    this.addManagedListener(window, 'blur', () => resetKnob());
  }

  private bindGlobalEvents(): void {
    const menu = document.getElementById('game-menu') as HTMLDetailsElement | null;
    this.addManagedListener(window, 'click', (e) => {
      const evt = e as MouseEvent;
      if (menu?.open && evt.target instanceof Element && !evt.target.closest('#game-menu summary')) {
        menu.open = false;
      }
    });

    this.addManagedListener(
      window,
      'pointerdown',
      (e) => {
        const evt = e as PointerEvent;
        this.markUserInteracted();
        const target = (evt.target as HTMLElement | null)?.closest?.('button') as HTMLElement | null;
        this.clearActivePointerPress();
        if (target) {
          target.classList.add('is-pressing');
          this.activePressedButton = target;
        }
      },
      { passive: true }
    );
    this.addManagedListener(window, 'pointerup', () => this.clearActivePointerPress(), { passive: true });
    this.addManagedListener(window, 'pointercancel', () => this.clearActivePointerPress(), { passive: true });
    this.addManagedListener(window, 'blur', () => this.clearActivePointerPress());

    // Phím tắt máy tính (chặn Ctrl/Meta/Alt để không cướp Ctrl+C/V/P/B/H của trình duyệt)
    this.addManagedListener(window, 'keydown', (e) => {
      const evt = e as KeyboardEvent;
      if (this.recipePicker?.open) return;
      if (evt.key === 'Tab') {
        this.trapFocusInOpenModal(evt);
        return;
      }
      if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
      if (this.talkPanel.isOpen()) {
        const onButton = document.activeElement?.tagName === 'BUTTON';
        if (evt.key === 'Escape') this.talkPanel.close();
        else if (evt.key === '1') this.talkPanel.choose(0);
        else if (evt.key === '2') this.talkPanel.choose(1);
        else if (!evt.repeat && (evt.key.toLowerCase() === 'e' || (!onButton && (evt.key === 'Enter' || evt.code === 'Space')))) {
          evt.preventDefault();
          this.talkPanel.advance();
        }
        return;
      }
      const activeTag = document.activeElement?.tagName ?? '';
      const isTextInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      const isControlFocused = activeTag === 'BUTTON' || activeTag === 'SUMMARY' || isTextInputFocused;

      if (evt.key === 'Escape') {
        if (menu?.open) {
          menu.open = false;
          menu.querySelector('summary')?.focus();
          return;
        }
        if (this.counterModeActive) {
          this.bistro3d?.exitCounterMode();
          return;
        }
        if (this.photoMode) {
          this.setPhotoMode(false);
          return;
        }
        if (this.guideModalOpen) {
          this.closeGuideModal();
          return;
        }
        if (this.shopModalOpen) {
          this.closeShopModal();
          return;
        }
      }
      if (isTextInputFocused) return;
      this.markUserInteracted();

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
      if (keyLower === 'b') {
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
      if (this.shutter.isClosed()) {
        if ((evt.key === 'Enter' || evt.code === 'Space') && !isControlFocused) {
          evt.preventDefault();
          this.shutter.open();
        }
        return;
      }

      if (evt.code === 'Space' && !isControlFocused) {
        evt.preventDefault();
        this.bistro3d?.triggerPrimaryAction();
        return;
      }
      if (evt.key === 'Shift' && !evt.repeat) {
        this.bistro3d?.triggerDash();
        return;
      }
      if (keyLower === 'x') {
        this.bistro3d?.tossHeldDish();
      }
      if (keyLower === 'v') {
        this.handleToggleCameraView();
      }
      if (keyLower === 'c') {
        if (this.streetViewMode) {
          this.streetViewMode = false;
          document.body?.classList.remove('overview-mode');
          const camBtn = document.getElementById('btn-toggle-cam-view');
          if (camBtn) camBtn.textContent = t(this.save.language, 'hud_overview');
        }
        this.bistro3d?.togglePointerLock();
      }
      if (keyLower === 'g') {
        this.openRecipeDialogSafely();
      }
      if (keyLower === 'p') {
        this.setPhotoMode(!this.photoMode);
      }
    });

    document.getElementById('btn-audio-toggle')?.addEventListener('click', () => {
      this.save.audioEnabled = !this.save.audioEnabled;
      this.audio.setEnabled(this.save.audioEnabled);
      this.save = this.saveManager.save(this.save);
      this.updateTopHud();
    });

    document.getElementById('btn-ambience-toggle')?.addEventListener('click', () => {
      this.save.ambienceEnabled = !this.save.ambienceEnabled;
      this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
      this.save = this.saveManager.save(this.save);
      this.updateTopHud();
    });

    document.getElementById('btn-lock-mouse')?.addEventListener('click', () => {
      if (this.streetViewMode) {
        this.streetViewMode = false;
        document.body?.classList.remove('overview-mode');
        const camBtn = document.getElementById('btn-toggle-cam-view');
        if (camBtn) camBtn.textContent = t(this.save.language, 'hud_overview');
      }
      this.bistro3d?.togglePointerLock();
    });
    document.getElementById('btn-toggle-cam-view')?.addEventListener('click', () => {
      this.handleToggleCameraView();
    });

    document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
      this.setPhotoMode(true);
    });
    document.getElementById('btn-exit-photo')?.addEventListener('click', () => {
      this.setPhotoMode(false);
    });
    document.getElementById('btn-snap-photo')?.addEventListener('click', () => {
      this.handleCapturePhotoPng();
    });

    document.getElementById('btn-reset-cam')?.addEventListener('click', () => {
      this.streetViewMode = true;
      this.bistro3d?.resetCameraAngle();
      if (typeof document !== 'undefined' && document.body?.classList) {
        document.body.classList.add('overview-mode');
      }
      const camBtn = document.getElementById('btn-toggle-cam-view');
      if (camBtn) camBtn.textContent = t(this.save.language, 'hud_first_person');
    });

    const btnSandbox = document.getElementById('btn-sandbox-toggle');
    if (btnSandbox) {
      btnSandbox.style.display = isSandboxToggleAvailable(this.save.level) ? 'inline-flex' : 'none';
      btnSandbox.addEventListener('click', () => {
        if (!isSandboxToggleAvailable(this.save.level)) return;
        this.save.sandboxUnlockAll = !this.save.sandboxUnlockAll;
        this.save = this.saveManager.save(this.save);
        this.resetShiftCounters();
        this.rollDailySpecialStation();
        this.bistro3d?.resetForNewShift();
        this.refreshNightQuests();
        this.renderQuickStationButtons();
        this.updateTopHud();
        this.showToast(
          this.save.language === 'en'
            ? this.save.sandboxUnlockAll
              ? 'All four stoves are open for you to try.'
              : 'Back to learning one stove at a time.'
            : this.save.sandboxUnlockAll
              ? 'Mở đủ bốn bếp cho bạn thử.'
              : 'Quay lại học từng bếp một.'
        );
      });
    }

    document.getElementById('btn-toss-dish')?.addEventListener('click', () => {
      this.bistro3d?.tossHeldDish();
    });
    const chooseRecipe = () => this.openRecipeDialogSafely();
    document.getElementById('btn-recipe')?.addEventListener('click', chooseRecipe);
    document.getElementById('btn-counter-recipe')?.addEventListener('click', chooseRecipe);
    document.getElementById('btn-deliver')?.addEventListener('click', () => this.bistro3d?.walkToBestTable());
    document.getElementById('btn-action-primary')?.addEventListener('click', () => {
      this.bistro3d?.triggerPrimaryAction();
    });
    document.getElementById('btn-dash')?.addEventListener('click', () => {
      this.bistro3d?.triggerDash();
    });
    document.getElementById('btn-counter-step')?.addEventListener('click', () => {
      this.bistro3d?.triggerCounterStep('primary');
    });
    document.getElementById('btn-counter-exit')?.addEventListener('click', () => {
      this.bistro3d?.exitCounterMode();
    });

    document.getElementById('btn-open-guide')?.addEventListener('click', () => this.openGuideModal());
    document.getElementById('btn-close-guide')?.addEventListener('click', () => this.closeGuideModal());
    document.getElementById('btn-guide-start')?.addEventListener('click', () => this.closeGuideModal());
    const guideModalEl = document.getElementById('guide-modal');
    guideModalEl?.addEventListener('click', (evt) => {
      if (evt.target === guideModalEl && this.guideModalOpen) this.closeGuideModal();
    });

    document.getElementById('btn-open-shop')?.addEventListener('click', () => this.openShopModal());
    document.getElementById('btn-open-settings')?.addEventListener('click', () => {
      this.openShopModal();
      this.setShopTab('perf');
    });
    document.getElementById('talk-panel')?.addEventListener('click', (evt) => {
      if (evt.target instanceof Element && !evt.target.closest('button')) this.talkPanel.advance();
    });
    document.getElementById('btn-close-shop')?.addEventListener('click', () => this.closeShopModal());
    const shopModalEl = document.getElementById('shop-modal');
    shopModalEl?.addEventListener('click', (evt) => {
      if (evt.target === shopModalEl && this.shopModalOpen) this.closeShopModal();
    });

    document.getElementById('btn-preset-high')?.addEventListener('click', () => this.applyPerfPreset('high'));
    document.getElementById('btn-preset-balanced')?.addEventListener('click', () => this.applyPerfPreset('balanced'));
    document.getElementById('btn-preset-low')?.addEventListener('click', () => this.applyPerfPreset('low'));

    for (const tab of SHOP_TABS) {
      const btn = document.getElementById(`shop-nav-${tab}`);
      btn?.addEventListener('click', () => this.setShopTab(tab));
      btn?.addEventListener('keydown', (evt) => {
        const step = evt.key === 'ArrowRight' ? 1 : evt.key === 'ArrowLeft' ? -1 : 0;
        if (step === 0) return;
        evt.preventDefault();
        const next = SHOP_TABS[(SHOP_TABS.indexOf(tab) + step + SHOP_TABS.length) % SHOP_TABS.length]!;
        this.setShopTab(next);
        document.getElementById(`shop-nav-${next}`)?.focus();
      });
    }

    document.getElementById('btn-toggle-fps')?.addEventListener('click', () => {
      this.save.fpsCap = this.save.fpsCap === 60 ? 30 : 60;
      this.commitPerformanceChange();
    });
    document.getElementById('btn-toggle-dpr')?.addEventListener('click', () => {
      const idx = DPR_STEPS.indexOf(this.save.dprCap);
      const next = DPR_STEPS[(idx + 1) % DPR_STEPS.length] ?? 1.5;
      this.save.dprCap = next;
      this.commitPerformanceChange();
    });
    document.getElementById('btn-toggle-shadows')?.addEventListener('click', () => {
      this.save.shadows3d = !this.save.shadows3d;
      this.commitPerformanceChange();
    });
    document.getElementById('btn-toggle-weather')?.addEventListener('click', () => {
      this.save.weatherFx = !this.save.weatherFx;
      this.commitPerformanceChange();
    });
    document.getElementById('btn-toggle-fps-hud')?.addEventListener('click', () => {
      this.save.showFpsHud = !this.save.showFpsHud;
      this.commitPerformanceChange();
    });
    document.getElementById('btn-toggle-zen')?.addEventListener('click', () => {
      this.save.zenMode = !this.save.zenMode;
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.updateTopHud();
      this.showToast(
        this.save.language === 'en'
          ? this.save.zenMode ? 'Nobody is in a hurry tonight.' : 'Guests will watch the clock again.'
          : this.save.zenMode ? 'Tối nay không ai vội.' : 'Khách lại nhìn đồng hồ rồi.'
      );
    });
    document.getElementById('btn-cycle-radio')?.addEventListener('click', () => {
      const idx = RADIO_CHANNELS.indexOf(this.save.radioChannel);
      this.save.radioChannel = RADIO_CHANNELS[(idx + 1) % RADIO_CHANNELS.length] ?? 'rain_night';
      this.audio.setRadioChannel(this.save.radioChannel);
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
    });
    document.getElementById('btn-cycle-theme')?.addEventListener('click', () => {
      const idx = BISTRO_THEMES.indexOf(this.save.bistroTheme);
      this.save.bistroTheme = BISTRO_THEMES[(idx + 1) % BISTRO_THEMES.length] ?? 'warm_alley';
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
    });
    document.getElementById('btn-toggle-lang')?.addEventListener('click', () => {
      this.save.language = this.save.language === 'vi' ? 'en' : 'vi';
      this.save = this.saveManager.save(this.save);
      applyStaticDomLanguage(this.save.language);
      const camBtn = document.getElementById('btn-toggle-cam-view');
      if (camBtn) {
        camBtn.textContent = t(this.save.language, this.streetViewMode ? 'hud_first_person' : 'hud_overview');
      }
      this.syncSettingsControls();
      this.updateOnboardingPill();
      this.renderQuickStationButtons();
      this.renderNightQuestsBar();
      this.renderShortcuts();
      this.syncShutterNote();
      this.updateTopHud();
      if (this.shopModalOpen) this.openShopModal();
    });
    document.getElementById('btn-toggle-endless')?.addEventListener('click', () => {
      const unlocked =
        this.save.level >= 12 || this.save.nightNumber >= 8 || this.save.sandboxUnlockAll;
      if (!this.endlessMode && !unlocked) {
        this.showToast(
          this.save.language === 'en'
            ? 'Opens from night 8, or at skill 12.'
            : 'Từ đêm thứ 8, hoặc tay nghề bậc 12 mới bán tới sáng được.'
        );
        return;
      }
      this.endlessMode = !this.endlessMode;
      this.resetShiftCounters();
      this.bistro3d?.resetForNewShift();
      this.syncSettingsControls();
      this.updateTopHud();
      this.showToast(
        this.save.language === 'en'
          ? this.endlessMode
            ? 'Open till morning. Close whenever you like.'
            : 'Back to normal hours.'
          : this.endlessMode
            ? 'Bán tới sáng. Muốn nghỉ lúc nào thì đóng cửa.'
            : 'Quay lại giờ bán bình thường.'
      );
    });
    document.getElementById('btn-end-endless')?.addEventListener('click', () => {
      if (!this.endlessMode) return;
      this.finishEndlessRun();
    });
    document.getElementById('btn-toggle-chef-mode')?.addEventListener('click', () => {
      this.save.manualRecipeMode = !this.save.manualRecipeMode;
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.showToast(
        this.save.language === 'en'
          ? this.save.manualRecipeMode ? 'You choose every ingredient yourself. Get it right for a bigger tip.' : 'The slip does the remembering again.'
          : this.save.manualRecipeMode ? 'Bạn tự chọn từng thứ. Nấu đúng thì được bo nhiều hơn.' : 'Bấm phiếu là nấu đúng món như cũ.'
      );
    });
    document.getElementById('btn-dismiss-onboarding')?.addEventListener('click', () => {
      this.save.onboardingDone = true;
      this.save = this.saveManager.save(this.save);
      this.updateOnboardingPill();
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

    document.getElementById('btn-export-save')?.addEventListener('click', () => this.handleExportSaveCode());
    document.getElementById('btn-import-save')?.addEventListener('click', () => this.handleImportSaveCode());
    document.getElementById('btn-reset-save')?.addEventListener('click', () => this.handleSafeResetSave());

    document.getElementById('btn-share-shift')?.addEventListener('click', () => this.handleShareShiftCard());
    document.getElementById('btn-double-reward')?.addEventListener('click', () => void this.handleClaimDoubleShiftReward());
    document.getElementById('btn-next-night')?.addEventListener('click', () => this.startNextNightShift());
    // isComposing: Enter đang chốt dấu của bộ gõ tiếng Việt thì chưa phải là viết xong.
    document.getElementById('diary-note')?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      this.startNextNightShift();
    });
  }

  private releasePointerLock(): void {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  private setPhotoMode(active: boolean): void {
    this.photoMode = active;
    if (active) this.releasePointerLock();
    if (typeof document !== 'undefined' && document.body?.classList) {
      if (active) document.body.classList.add('photo-mode');
      else document.body.classList.remove('photo-mode');
    }
  }

  private handleCapturePhotoPng(): void {
    const dataUrl = this.bistro3d?.captureSnapshotDataUrl() ?? null;
    if (!dataUrl) {
      this.showToast(
        this.save.language === 'en'
          ? 'Couldn’t take the photo.'
          : 'Chưa chụp được. Thử lại nha.'
      );
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `tiem_an_dem_3d_dem_${this.save.nightNumber}.png`;
    a.style.display = 'none';
    document.body?.appendChild?.(a);
    a.click?.();
    a.remove?.();
    this.setPhotoMode(false);
    this.showToast(
      this.save.language === 'en'
        ? 'Photo saved.'
        : 'Đã lưu hình vào máy.'
    );
  }

  private handleToggleCameraView(): void {
    this.bistro3d?.exitCounterMode();
    this.streetViewMode = !this.streetViewMode;
    this.bistro3d?.setStreetView(this.streetViewMode);
    if (typeof document !== 'undefined' && document.body?.classList) {
      if (this.streetViewMode) document.body.classList.add('overview-mode');
      else document.body.classList.remove('overview-mode');
    }
    const camBtn = document.getElementById('btn-toggle-cam-view');
    if (camBtn) {
      camBtn.textContent = t(this.save.language, this.streetViewMode ? 'hud_first_person' : 'hud_overview');
    }
  }

  private applyPerfPreset(preset: PerfPresetId): void {
    this.save.perfPreset = preset;
    if (preset === 'high') {
      this.save.fpsCap = 60;
      this.save.dprCap = 2;
      this.save.shadows3d = true;
      this.save.weatherFx = true;
    } else if (preset === 'balanced') {
      this.save.fpsCap = 60;
      this.save.dprCap = 1.5;
      this.save.shadows3d = true;
      this.save.weatherFx = true;
    } else {
      this.save.fpsCap = 30;
      this.save.dprCap = 1;
      this.save.shadows3d = false;
      this.save.weatherFx = false;
    }
    this.commitPerformanceChange();
  }

  private commitPerformanceChange(): void {
    this.save = this.saveManager.save(this.save);
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);
    this.syncSettingsControls();
  }

  private isRainstormRush(): boolean {
    if (this.endlessMode) return (this.endlessServedInRun % 10) >= 6;
    return getNightEventForNight(this.save.nightNumber).rainBias;
  }

  private getCurrentSpecialStation(): StationId {
    return this.dailySpecialStation;
  }

  private updateOnboardingPill(): void {
    const pill = document.getElementById('onboarding-guide-pill');
    const txt = document.getElementById('onboarding-step-text');
    if (!pill || !txt) return;
    if (this.save.onboardingDone || this.shutter.isClosed()) {
      pill.classList.add('hidden');
      return;
    }
    pill.classList.remove('hidden');
    const key =
      this.onboardingStep === 0
        ? 'onboard_step_1'
        : this.onboardingStep === 1
          ? 'onboard_step_2'
          : 'onboard_step_3';
    txt.textContent = t(this.save.language, key);
  }

  private finishEndlessRun(): void {
    this.endlessMode = false;
    if (this.endlessServedInRun > this.save.endlessBestServed) {
      this.save.endlessBestServed = this.endlessServedInRun;
    }
    if (this.endlessCoinsInRun > this.save.endlessBestCoins) {
      this.save.endlessBestCoins = this.endlessCoinsInRun;
    }
    this.save = this.saveManager.save(this.save);
    this.syncSettingsControls();
    this.openEndOfNightModal(true);
  }

  private handleOrderOutcome(evt: TableOutcomeEvent): void {
    const order = evt.order;
    const prevVisits = this.save.customerVisits[order.customerId] ?? 0;
    const nightEvent = getNightEventForNight(this.save.nightNumber);
    const specialStation = this.getCurrentSpecialStation();
    const isRain = this.isRainstormRush();
    const regularTipBonus = evt.isPass && prevVisits >= 3 ? Math.round(evt.tipCoins * 0.15) : 0;
    const eventTipBonus =
      evt.isPass && !isRain && nightEvent.tipBonusPct > 0
        ? Math.round(evt.tipCoins * (nightEvent.tipBonusPct / 100))
        : 0;
    const dailySpecialBonus = computeDailySpecialBonus(order, specialStation, evt.isPass, evt.earnedCoins);
    const rainBonus = evt.isPass && isRain ? Math.round(evt.earnedCoins * 0.15) : 0;
    const chefMasteryBonus =
      this.save.manualRecipeMode && evt.isPass && evt.accuracyScore >= 90
        ? Math.round(evt.earnedCoins * 0.15)
        : 0;
    const custProfile = CUSTOMERS_STORY_CONFIG.find((c) => c.id === order.customerId);
    const hasFavoriteDish =
      evt.isPass &&
      evt.accuracyScore === 100 &&
      order.items.some((it) => isCustomerFavoriteDish(order.customerId, it));
    const favBonus = hasFavoriteDish ? Math.round(evt.earnedCoins * 0.1) : 0;
    const usualTipBonus =
      order.isUsualOrder && evt.isPass && evt.accuracyScore >= 90
        ? Math.max(4, Math.round(evt.tipCoins * 0.25))
        : 0;

    this.save.currentStreak = evt.isPass ? this.save.currentStreak + 1 : 0;
    this.shiftCurrentStreak = evt.isPass ? this.shiftCurrentStreak + 1 : 0;
    if (this.save.currentStreak > this.save.bestStreak) {
      this.save.bestStreak = this.save.currentStreak;
    }
    const streakPct = this.save.currentStreak >= 2 ? Math.min(15, (this.save.currentStreak - 1) * 3) : 0;
    const streakBonus = evt.isPass && streakPct > 0 ? Math.round(evt.earnedCoins * (streakPct / 100)) : 0;

    const totalTips = evt.tipCoins + regularTipBonus + streakBonus + eventTipBonus + usualTipBonus;
    if (usualTipBonus > 0) {
      const who = getShortGuestName(order.customerId, this.save.language);
      this.showToast(
        this.save.language === 'en'
          ? `Just how ${who} likes it. An extra ${formatMoney(usualTipBonus)}.`
          : `Đúng món quen của ${who}, được bo thêm ${formatMoney(usualTipBonus)}.`
      );
    }
    const totalSpecialBonus =
      evt.comboBonusCoins + evt.vipBonusCoins + rainBonus + favBonus + dailySpecialBonus + chefMasteryBonus;
    let totalEarned = evt.earnedCoins + totalTips + totalSpecialBonus;
    const feastXpBonus = evt.isPass && this.isAlleyFeastActiveNow() ? Math.round(evt.earnedXp * 0.25) : 0;
    const eventXpBonus = evt.isPass ? Math.round(evt.earnedXp * (nightEvent.xpBonusPct / 100)) : 0;
    let totalXp = evt.earnedXp + eventXpBonus + feastXpBonus;

    const finishedQuests = advanceNightQuests(this.nightQuests, {
      isPass: evt.isPass,
      accuracyScore: evt.accuracyScore,
      isCombo: order.isCombo,
      goldenZoneHits: evt.goldenZoneHits,
      patienceRatio01: evt.patienceRatio01,
      currentStreak: this.shiftCurrentStreak
    });
    for (const q of finishedQuests) {
      totalEarned += q.rewardCoins;
      totalXp += q.rewardXp;
      const qTitle = localizeQuestTitle(q.kind, q.title, this.save.language);
      this.showToast(
        this.save.language === 'en'
          ? `Done for tonight: ${lowerFirst(qTitle)}. ${formatMoney(q.rewardCoins)} more.`
          : `Xong việc tối nay: ${lowerFirst(qTitle)}. Thêm ${formatMoney(q.rewardCoins)}.`
      );
    }
    this.renderNightQuestsBar();

    const prevLevel = this.save.level;
    this.save.coins += totalEarned;
    this.save.xp += totalXp;
    this.save.level = computeLevelFromXp(this.save.xp);

    // Chỉ cộng lượt phục vụ đạt chuẩn, mở ký ức khách quen và chuỗi Endless khi đơn PASS
    if (evt.isPass) {
      this.save.totalServed += 1;
      const newVisits = prevVisits + 1;
      this.save.customerVisits[order.customerId] = newVisits;
      if (custProfile) {
        const unlockedStory = custProfile.storyMilestones.find((m) => m.visitsRequired === newVisits);
        if (unlockedStory) {
          const who = getShortGuestName(custProfile.id, this.save.language);
          this.showToast(
            this.save.language === 'en' ? `The book has a new line about ${who}.` : `Sổ quán có thêm một dòng về ${who}.`
          );
        }
      }
      if (evt.accuracyScore >= 90) {
        this.save.perfectServed += 1;
        this.perfectInShift += 1;
        this.save.customerPerfects[order.customerId] = (this.save.customerPerfects[order.customerId] ?? 0) + 1;
      }
      this.servedPassInShift += 1;
    }

    this.coinsEarnedInShift += totalEarned;
    this.tipsInShift += totalTips;
    this.ordersCompletedInShift += 1;
    this.tonight.v.push({
      g: Math.max(0, DIARY_GUESTS.indexOf(order.customerId)),
      q: !evt.isPass ? 0 : evt.accuracyScore >= 90 ? 2 : 1,
      d: dishCodeOf(order.items[0]),
      t: this.talkedAtTable.get(order.customerId) ?? 0
    });
    this.talkedAtTable.delete(order.customerId);
    if (this.endlessMode) {
      if (evt.isPass) this.endlessServedInRun += 1;
      this.endlessCoinsInRun += totalEarned;
      if (this.endlessServedInRun > this.save.endlessBestServed) {
        this.save.endlessBestServed = this.endlessServedInRun;
      }
      if (this.endlessCoinsInRun > this.save.endlessBestCoins) {
        this.save.endlessBestCoins = this.endlessCoinsInRun;
      }
    }
    if (!this.save.onboardingDone) {
      this.save.onboardingDone = true;
      this.updateOnboardingPill();
    }

    this.save = this.saveManager.save(this.save);
    const coinPan = Math.max(-0.82, Math.min(0.82, evt.worldX / 8.2));
    if (totalEarned > 0) this.audio.playCoinChime(evt.isPass && evt.accuracyScore >= 90, coinPan);
    if (evt.isPass && (evt.accuracyScore >= 95 || evt.vipBonusCoins > 0)) {
      this.platform.happyTime(0.75);
    }

    if (this.save.level > prevLevel) {
      this.bistro3d?.syncUpgradesAndUnlocks();
      this.renderQuickStationButtons();
      this.announceLevelUp();
    }

    this.checkAndClaimAchievements(true);
    this.updateTopHud();

    if (!this.endlessMode && this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    }
  }

  private announceLevelUp(): void {
    const { level, language: lang } = this.save;
    const isEn = lang === 'en';
    const station = STATIONS_META.find((m) => m.unlockLevel === level && level > 1);
    const decor = DECOR_UPGRADES_CONFIG.find((d) => d.unlockLevel === level && level > 1);
    const head = isEn ? `Skill ${level}.` : `Tay nghề lên bậc ${level}.`;
    let tail = '';
    if (station) {
      const name = this.getStationName(station.id);
      tail = isEn ? ` The ${name.toLowerCase()} is yours to use now.` : ` Dùng được ${name.toLowerCase()} rồi.`;
    } else if (decor) {
      const name = lowerFirst(localizeDecor(decor.id, 'name', decor.name, lang));
      tail = isEn ? ` You can buy this now: ${name}.` : ` Sắm được ${name} rồi.`;
    }
    this.showToast(head + tail);
  }

  private handleCustomerWalkOut(_customerId: string): void {
    this.save.currentStreak = 0;
    this.shiftCurrentStreak = 0;
    this.ordersCompletedInShift += 1;
    this.tonight.l += 1;
    this.save = this.saveManager.save(this.save);
    this.updateTopHud();
    const isEn = this.save.language === 'en';
    const hint = this.walkOutHintShown
      ? ''
      : isEn
        ? ' You can turn on Easy pace in Settings.'
        : ' Thấy gấp quá thì bật Thong thả trong Cài đặt.';
    this.walkOutHintShown = true;
    this.showToast((isEn ? 'Someone waited too long and left.' : 'Có khách đợi lâu quá nên về rồi.') + hint);
    if (!this.endlessMode && this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    }
  }

  private renderQuickStationButtons(): void {
    const bar = document.getElementById('quick-station-bar');
    if (!bar) return;
    bar.innerHTML = '';
    this.quickStationRefs.clear();
    const unlocked = new Set(getUnlockedStations(this.save.level, this.save.sandboxUnlockAll));
    for (const meta of STATIONS_META) {
      const isUnlocked = unlocked.has(meta.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !isUnlocked;
      btn.className = `quick-station-btn${isUnlocked ? '' : ' locked'}`;
      const label = document.createElement('span');
      label.textContent = this.getStationLabel(meta.id);
      btn.appendChild(label);
      if (!isUnlocked) {
        const need = document.createElement('small');
        need.textContent = this.save.language === 'en' ? `skill ${meta.unlockLevel}` : `bậc ${meta.unlockLevel}`;
        btn.appendChild(need);
      }
      const badge = document.createElement('span');
      badge.className = 'qs-badge';
      badge.style.display = 'none';
      if (isUnlocked) {
        btn.appendChild(badge);
        this.quickStationRefs.set(meta.id, { btn, badge });
      }
      btn.addEventListener('click', () => {
        this.bistro3d?.commandWalkToStation(meta.id);
      });
      bar.appendChild(btn);
    }
    if (this.lastStationStatuses.length > 0) {
      this.updateQuickStationBadges(this.lastStationStatuses);
    }
  }

  private updateQuickStationBadges(statuses: readonly StationHudStatus[]): void {
    this.lastStationStatuses = statuses;
    for (const st of statuses) {
      const ref = this.quickStationRefs.get(st.id);
      if (!ref) continue;
      ref.btn.classList.remove('st-cooking', 'st-golden', 'st-burnt', 'st-refill');
      if (st.state === 'cooking') ref.btn.classList.add('st-cooking');
      else if (st.state === 'golden') ref.btn.classList.add('st-golden');
      else if (st.state === 'burnt') ref.btn.classList.add('st-burnt');
      else if (st.state === 'refill') ref.btn.classList.add('st-refill');

      if (st.state === 'refill') {
        ref.badge.textContent = '!';
        ref.badge.style.display = 'inline-flex';
      } else if (st.pendingCount > 0) {
        ref.badge.textContent = String(st.pendingCount);
        ref.badge.style.display = 'inline-flex';
      } else {
        ref.badge.textContent = '';
        ref.badge.style.display = 'none';
      }
    }
  }

  private renderHeldDishesBar(held: readonly HeldDishItem[], maxCarry: number): void {
    const row = document.getElementById('held-row');
    if (row) row.hidden = held.length === 0;
    const list = document.getElementById('held-dishes-list');
    const btnToss = document.getElementById('btn-toss-dish') as HTMLButtonElement | null;
    const btnDeliver = document.getElementById('btn-deliver') as HTMLButtonElement | null;
    const hasBurnt = held.some((d) => d.isBurnt);
    const allBurnt = held.length > 0 && held.every((d) => d.isBurnt);
    const isEn = this.save.language === 'en';
    if (btnToss) {
      btnToss.disabled = held.length === 0;
      if (hasBurnt) btnToss.classList.add('urgent');
      else btnToss.classList.remove('urgent');
    }
    if (btnDeliver) {
      btnDeliver.hidden = allBurnt;
    }
    if (!list) return;
    list.innerHTML = '';
    if (held.length === 0) {
      list.textContent = t(this.save.language, 'hud_held_empty');
      return;
    }
    for (const dish of held) {
      const chip = document.createElement('span');
      chip.className = `held-dish${dish.isBurnt ? ' burnt' : dish.isGolden ? ' golden' : ''}`;
      const baseLabel = dish.dishLabel || this.getStationLabel(dish.station);
      chip.textContent = dish.isBurnt ? `${baseLabel}, ${isEn ? 'burnt' : 'cháy rồi'}` : baseLabel;
      list.appendChild(chip);
    }
    if (held.length >= maxCarry) {
      const full = document.createElement('small');
      full.textContent = isEn ? 'hands full' : 'hết tay cầm';
      list.appendChild(full);
    }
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
    const isEn = this.save.language === 'en';
    for (const q of this.nightQuests) {
      const chip = document.createElement('li');
      chip.className = `todo-item${q.claimed ? ' done' : ''}`;
      const qTitle = localizeQuestTitle(q.kind, q.title, this.save.language);
      const progress = isEn ? `${q.progress} of ${q.target}` : `được ${q.progress}/${q.target}`;
      chip.textContent = q.claimed ? qTitle : `${qTitle} (${progress}). ${isEn ? 'Worth' : 'Được thêm'} ${formatMoney(q.rewardCoins)}.`;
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
    }
    this.save = this.saveManager.save(this.save);
    this.audio.playCoinChime(true);
    this.platform.happyTime(0.85);
    if (announceToast) {
      const names = newlyUnlocked
        .map((a) => localizeAchievement(a.id, 'title', a.title, this.save.language))
        .join(', ');
      this.showToast(`${names}. +${formatMoney(totalAchCoins)}`);
    }
    return totalAchCoins;
  }

  private syncSettingsControls(): void {
    const setActive = (id: string, active: boolean): void => {
      const el = document.getElementById(id);
      if (!el) return;
      if (active) el.classList.add('active');
      else el.classList.remove('active');
    };
    setActive('btn-preset-high', this.save.perfPreset === 'high');
    setActive('btn-preset-balanced', this.save.perfPreset === 'balanced');
    setActive('btn-preset-low', this.save.perfPreset === 'low');

    const isEn = this.save.language === 'en';
    const btnFps = document.getElementById('btn-toggle-fps');
    if (btnFps) btnFps.textContent = `${isEn ? 'Up to' : 'Tối đa'} ${this.save.fpsCap} FPS`;

    const btnDpr = document.getElementById('btn-toggle-dpr');
    if (btnDpr) btnDpr.textContent = isEn ? `Sharpness: ${this.save.dprCap}x` : `Độ nét: ${this.save.dprCap}x`;

    const btnShadows = document.getElementById('btn-toggle-shadows');
    if (btnShadows) {
      btnShadows.textContent = isEn
        ? `Shadows: ${this.save.shadows3d ? 'On' : 'Off'}`
        : this.save.shadows3d ? 'Bóng đổ: Bật' : 'Bóng đổ: Tắt';
      btnShadows.setAttribute?.('aria-pressed', String(this.save.shadows3d));
    }

    const btnWeather = document.getElementById('btn-toggle-weather');
    if (btnWeather) {
      btnWeather.textContent = isEn
        ? `Rain and steam: ${this.save.weatherFx ? 'On' : 'Off'}`
        : this.save.weatherFx ? 'Mưa và khói: Bật' : 'Mưa và khói: Tắt';
      btnWeather.setAttribute?.('aria-pressed', String(this.save.weatherFx));
    }

    const btnFpsHud = document.getElementById('btn-toggle-fps-hud');
    if (btnFpsHud) {
      btnFpsHud.textContent = isEn
        ? `Show FPS: ${this.save.showFpsHud ? 'On' : 'Off'}`
        : this.save.showFpsHud ? 'Hiện số FPS: Bật' : 'Hiện số FPS: Tắt';
      btnFpsHud.setAttribute?.('aria-pressed', String(this.save.showFpsHud));
    }

    const btnZen = document.getElementById('btn-toggle-zen');
    if (btnZen) {
      btnZen.textContent = isEn
        ? `Easy pace: ${this.save.zenMode ? 'On' : 'Off'}`
        : this.save.zenMode ? 'Thong thả: Bật' : 'Thong thả: Tắt';
      btnZen.setAttribute?.('aria-pressed', String(this.save.zenMode));
    }

    for (const id of ['btn-preset-high', 'btn-preset-balanced', 'btn-preset-low']) {
      const el = document.getElementById(id);
      el?.setAttribute?.('aria-pressed', String(el.classList.contains('active')));
    }

    const btnRadio = document.getElementById('btn-cycle-radio');
    if (btnRadio) btnRadio.textContent = t(this.save.language, `radio_${this.save.radioChannel}`);

    const btnTheme = document.getElementById('btn-cycle-theme');
    if (btnTheme) btnTheme.textContent = t(this.save.language, `theme_${this.save.bistroTheme}`);

    const btnLang = document.getElementById('btn-toggle-lang');
    if (btnLang) btnLang.textContent = t(this.save.language, 'lang_label');

    const btnEndless = document.getElementById('btn-toggle-endless');
    if (btnEndless) {
      btnEndless.textContent = t(this.save.language, this.endlessMode ? 'endless_on' : 'endless_off');
      btnEndless.setAttribute?.('aria-pressed', String(this.endlessMode));
    }

    const btnChefMode = document.getElementById('btn-toggle-chef-mode');
    if (btnChefMode) {
      btnChefMode.textContent = t(this.save.language, this.save.manualRecipeMode ? 'chef_mode_on' : 'chef_mode_off');
      btnChefMode.setAttribute?.('aria-pressed', String(this.save.manualRecipeMode));
      if (this.save.manualRecipeMode) btnChefMode.classList.add('active');
      else btnChefMode.classList.remove('active');
    }

    const btnEndEndless = document.getElementById('btn-end-endless');
    if (btnEndEndless) {
      if (this.endlessMode) btnEndEndless.classList.remove('hidden');
      else btnEndEndless.classList.add('hidden');
    }

    const sliderSfx = document.getElementById('slider-sfx-vol') as HTMLInputElement | null;
    const valSfx = document.getElementById('val-sfx-vol');
    const sliderAmb = document.getElementById('slider-amb-vol') as HTMLInputElement | null;
    const valAmb = document.getElementById('val-amb-vol');
    if (sliderSfx) sliderSfx.value = String(this.save.sfxVolume);
    if (valSfx) valSfx.textContent = String(this.save.sfxVolume);
    if (sliderAmb) sliderAmb.value = String(this.save.ambienceVolume);
    if (valAmb) valAmb.textContent = String(this.save.ambienceVolume);
  }

  private handleExportSaveCode(): void {
    const code = exportSaveCode(this.save);
    const inputEl = document.getElementById('input-save-code') as HTMLInputElement | null;
    if (inputEl) {
      inputEl.value = code;
      inputEl.select?.();
    }
    const isEn = this.save.language === 'en';
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(code).then(
        () =>
          this.showToast(
            isEn ? 'Code copied. Paste it on the other device.' : 'Đã chép mã. Dán vào máy kia là xong.'
          ),
        () =>
          this.showToast(
            isEn ? 'The code is in the box. Copy it from there.' : 'Mã nằm trong ô rồi, bạn chép từ đó nha.'
          )
      );
    } else {
      this.showToast(
        isEn ? 'The code is in the box. Copy it from there.' : 'Mã nằm trong ô rồi, bạn chép từ đó nha.'
      );
    }
  }

  private handleImportSaveCode(): void {
    const isEn = this.save.language === 'en';
    const inputEl = document.getElementById('input-save-code') as HTMLInputElement | null;
    const rawCode = inputEl ? inputEl.value : '';
    const imported = importSaveCode(rawCode);
    if (!imported) {
      this.showToast(
        isEn
          ? 'This code doesn’t work. Check that you pasted all of it.'
          : 'Mã này không dùng được. Coi lại có dán thiếu khúc nào không.'
      );
      return;
    }
    if (!isSandboxToggleAvailable(imported.level)) {
      imported.sandboxUnlockAll = false;
    }
    this.save = this.saveManager.save(imported);
    this.audio.setEnabled(this.save.audioEnabled);
    this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
    this.audio.setSfxVolume(this.save.sfxVolume);
    this.audio.setAmbienceVolume(this.save.ambienceVolume);
    this.audio.setRadioChannel(this.save.radioChannel);
    applyStaticDomLanguage(this.save.language);
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);

    this.endlessMode = false;
    this.resetShiftCounters();
    this.onboardingStep = 0;
    this.rollDailySpecialStation();
    this.bistro3d?.resetForNewShift();

    if (inputEl) inputEl.value = '';
    const camBtn = document.getElementById('btn-toggle-cam-view');
    if (camBtn) {
      camBtn.textContent = t(this.save.language, this.streetViewMode ? 'hud_first_person' : 'hud_overview');
    }
    this.dismissTransientBanners();
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.updateOnboardingPill();
    this.syncSettingsControls();
    this.updateTopHud();
    this.openShopModal();
    this.showToast(
      this.save.language === 'en'
        ? `Your shop is here. Night ${this.save.nightNumber}, ${formatMoney(this.save.coins)} in the box.`
        : `Quán qua đây rồi. Đêm ${this.save.nightNumber}, trong hộp có ${formatMoney(this.save.coins)}.`
    );
  }

  private dismissTransientBanners(): void {
    if (this.whisperTimeoutId !== null) {
      window.clearTimeout(this.whisperTimeoutId);
      this.whisperTimeoutId = null;
    }
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
    this.toastQueue.length = 0;
    document.getElementById('customer-whisper-bar')?.classList.remove('visible');
    document.getElementById('toast-banner')?.classList.remove('visible');
  }

  private handleSafeResetSave(): void {
    const btn = document.getElementById('btn-reset-save');
    if (!this.resetConfirmArmed) {
      this.resetConfirmArmed = true;
      if (btn) btn.textContent = t(this.save.language, 'shop_reset_confirm');
      return;
    }
    this.resetConfirmArmed = false;
    this.save = this.saveManager.reset();
    if (btn) btn.textContent = t(this.save.language, 'shop_reset_btn');
    this.audio.setEnabled(this.save.audioEnabled);
    this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
    this.audio.setSfxVolume(this.save.sfxVolume);
    this.audio.setAmbienceVolume(this.save.ambienceVolume);
    this.audio.setRadioChannel(this.save.radioChannel);
    applyStaticDomLanguage(this.save.language);
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);

    this.endlessMode = false;
    this.resetShiftCounters();
    this.onboardingStep = 0;
    this.rollDailySpecialStation();
    this.bistro3d?.resetForNewShift();
    this.closeShopModal();
    const camBtn = document.getElementById('btn-toggle-cam-view');
    if (camBtn) {
      camBtn.textContent = t(this.save.language, this.streetViewMode ? 'hud_first_person' : 'hud_overview');
    }
    this.dismissTransientBanners();
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.updateOnboardingPill();
    this.syncSettingsControls();
    this.updateTopHud();
    this.shutter.close();
    this.setShellInert(true);
  }

  private openGuideModal(): void {
    const modal = document.getElementById('guide-modal');
    if (!modal) return;
    if (!this.guideModalOpen) this.captureModalFocusOrigin();
    this.releasePointerLock();
    this.bistro3d?.exitCounterMode();
    if (this.photoMode) this.setPhotoMode(false);
    if (this.shopModalOpen) {
      this.shopModalOpen = false;
      document.getElementById('shop-modal')?.classList.add('hidden');
    }
    this.guideModalOpen = true;
    this.platform.gameplayStop();
    modal.classList.remove('hidden');
    this.focusFirstInModal(modal);
  }

  private closeGuideModal(): void {
    this.guideModalOpen = false;
    document.getElementById('guide-modal')?.classList.add('hidden');
    if (!this.shopModalOpen && !this.shiftModalOpen) {
      this.resumePlayIfClear();
      this.restoreFocusAfterModal();
    }
  }

  private setShopTab(tab: ShopTabId): void {
    const modal = document.getElementById('shop-modal');
    if (!modal) return;
    this.shopTab = tab;
    for (const id of SHOP_TABS) {
      const pill = document.getElementById(`shop-nav-${id}`);
      if (id === tab) {
        modal.classList.add(`tab-${id}`);
        pill?.classList.add('active');
      } else {
        modal.classList.remove(`tab-${id}`);
        pill?.classList.remove('active');
      }
      pill?.setAttribute?.('aria-selected', String(id === tab));
      pill?.setAttribute?.('tabindex', id === tab ? '0' : '-1');
    }
    document.getElementById(`shop-nav-${tab}`)?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    const page = document.getElementById('book-page');
    if (page) page.scrollTop = 0;
  }

  private renderShortcuts(): void {
    const list = document.getElementById('guide-shortcuts');
    if (!list) return;
    list.innerHTML = '';
    for (const [key, vi, en] of SHORTCUTS) {
      const dt = document.createElement('dt');
      dt.textContent = key;
      const dd = document.createElement('dd');
      dd.textContent = this.save.language === 'en' ? en : vi;
      list.appendChild(dt);
      list.appendChild(dd);
    }
  }

  private openShopModal(): void {
    const modal = document.getElementById('shop-modal');
    const list = document.getElementById('shop-upgrades-list');
    const memList = document.getElementById('customer-memories-list');
    if (!modal || !list || !memList) return;

    const wasAlreadyOpen = this.shopModalOpen;
    if (!wasAlreadyOpen) this.captureModalFocusOrigin();
    this.releasePointerLock();
    this.bistro3d?.exitCounterMode();
    if (this.photoMode) this.setPhotoMode(false);
    if (this.guideModalOpen) {
      this.guideModalOpen = false;
      document.getElementById('guide-modal')?.classList.add('hidden');
    }
    this.shopModalOpen = true;
    this.resetConfirmArmed = false;
    const btnReset = document.getElementById('btn-reset-save');
    if (btnReset) btnReset.textContent = t(this.save.language, 'shop_reset_btn');
    this.syncSettingsControls();
    this.platform.gameplayStop();

    const modalBox = document.getElementById('book-page');
    const prevScrollTop = modalBox ? modalBox.scrollTop : 0;

    modal.classList.remove('hidden');
    renderShopModalContent({
      save: this.save,
      listEl: list,
      memListEl: memList,
      achListEl: document.getElementById('achievements-list'),
      diaryEl: document.getElementById('diary-pages'),
      helperBoxEl: document.getElementById('helper-upgrade-box'),
      feastBoxEl: document.getElementById('feast-sink-box'),
      alleyFeastActive: this.save.alleyFeastActiveNight === this.save.nightNumber,
      isEndless: this.endlessMode,
      catalogListEl: document.getElementById('menu-catalog-list'),
      onInsufficientCoins: () => {
        this.showToast(
          this.save.language === 'en'
            ? 'Not enough in the box yet.'
            : 'Trong hộp chưa đủ tiền.'
        );
      },
      onActivateAlleyFeast: (cost) => {
        this.save.coins -= cost;
        this.save.alleyFeastActiveNight = this.save.nightNumber;
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        this.showToast(
          this.save.language === 'en'
            ? 'The whole alley eats well tonight.'
            : 'Đêm nay đãi cả hẻm.'
        );
        this.openShopModal();
      },
      onBuyHelperUpgrade: (cost, nextLevel) => {
        this.save.coins -= cost;
        this.save.helperLevel = nextLevel;
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        this.showToast(
          this.save.language === 'en'
            ? nextLevel >= 3 ? 'The kid knows the job by heart now.' : 'The kid is getting faster.'
            : nextLevel >= 3 ? 'Đứa nhỏ rành việc rồi, khỏi chỉ nữa.' : 'Đứa nhỏ làm lẹ hơn rồi.'
        );
        this.openShopModal();
      },
      onBuyUpgrade: (upgradeId, upgradeName, cost) => {
        this.save.coins -= cost;
        this.save.ownedUpgrades.push(upgradeId);
        this.save = this.saveManager.save(this.save);
        this.bistro3d?.syncUpgradesAndUnlocks();
        const unlockedAchCoins = this.checkAndClaimAchievements(true);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        if (unlockedAchCoins === 0) {
          const localName = localizeDecor(upgradeId, 'name', upgradeName, this.save.language);
          this.showToast(this.save.language === 'en' ? `${localName}, now in the shop.` : `Đã đặt ${lowerFirst(localName)} vô quán.`);
        }
        this.openShopModal();
      }
    });

    if (modalBox && prevScrollTop > 0) {
      modalBox.scrollTop = prevScrollTop;
    }
    if (!wasAlreadyOpen) {
      this.setShopTab(this.shopTab);
      this.focusFirstInModal(modal);
    }
  }

  private closeShopModal(): void {
    this.shopModalOpen = false;
    this.resetConfirmArmed = false;
    document.getElementById('shop-modal')?.classList.add('hidden');
    if (!this.shiftModalOpen && !this.guideModalOpen) {
      this.resumePlayIfClear();
      this.restoreFocusAfterModal();
    }
  }

  private openEndOfNightModal(fromEndless = false): void {
    const modal = document.getElementById('shift-summary-modal');
    const summaryEl = document.getElementById('shift-summary-text');
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (!modal || !summaryEl) return;

    this.captureModalFocusOrigin();
    this.releasePointerLock();
    this.bistro3d?.exitCounterMode();
    if (this.photoMode) this.setPhotoMode(false);
    if (this.shopModalOpen) {
      this.shopModalOpen = false;
      document.getElementById('shop-modal')?.classList.add('hidden');
    }
    if (this.guideModalOpen) {
      this.guideModalOpen = false;
      document.getElementById('guide-modal')?.classList.add('hidden');
    }
    this.lastSummaryWasEndless = fromEndless;
    this.shiftModalOpen = true;
    this.rewardClaimedThisShift = false;
    this.rewardRequestPending = false;
    this.platform.gameplayStop();

    const isNewRecord =
      !fromEndless && this.coinsEarnedInShift > 0 && this.coinsEarnedInShift > this.save.bestShiftCoins;
    if (isNewRecord) {
      this.save.bestShiftCoins = this.coinsEarnedInShift;
      this.save = this.saveManager.save(this.save);
      this.platform.happyTime(0.95);
    }

    this.dismissTransientBanners();
    this.tonight.c = fromEndless ? this.endlessCoinsInRun : this.coinsEarnedInShift;
    this.tonight.tip = this.tipsInShift;
    renderDiaryPage(summaryEl, this.tonight, this.save.language);
    const extra = this.describeRecord(fromEndless, isNewRecord);
    if (extra) {
      const p = document.createElement('p');
      p.className = 'diary-record';
      p.textContent = extra;
      summaryEl.appendChild(p);
    }
    const noteWrap = document.getElementById('diary-note-wrap');
    if (noteWrap) noteWrap.hidden = fromEndless;
    const noteInput = document.getElementById('diary-note') as HTMLInputElement | null;
    if (noteInput) noteInput.value = '';

    if (btnReward) {
      const earnedRef = this.tonight.c;
      const bonusCap = fromEndless ? Math.min(earnedRef, 300) : earnedRef;
      btnReward.hidden = !this.platform.hasRewardedAds() || bonusCap <= 0;
      btnReward.disabled = false;
      btnReward.textContent = this.rewardLabel(bonusCap);
    }
    this.shutter.close();
    this.setShellInert(true);
    modal.classList.remove('hidden');
    this.focusFirstInModal(modal);
  }

  private describeRecord(fromEndless: boolean, isNewRecord: boolean): string {
    const isEn = this.save.language === 'en';
    if (fromEndless) {
      const best = this.save.endlessBestServed;
      return isEn
        ? `Open till morning: ${this.endlessServedInRun} guests. The most so far is ${best}.`
        : `Bán tới sáng: ${this.endlessServedInRun} khách. Nhiều nhất từ trước tới giờ là ${best}.`;
    }
    if (isNewRecord && this.save.nightNumber > 1) return isEn ? 'The best night so far.' : 'Đêm bán được nhiều nhất từ hồi mở quán.';
    return '';
  }

  private rewardLabel(amount: number): string {
    return this.save.language === 'en' ? `Watch an ad, get ${formatMoney(amount)} more` : `Xem quảng cáo, thêm ${formatMoney(amount)}`;
  }

  /** Chép trang nhật ký thành chữ để dán cho bạn bè. */
  private handleShareShiftCard(): void {
    const lang = this.save.language;
    const isEn = lang === 'en';
    this.tonight.me = this.readDiaryNote();
    const title = isEn ? `Midnight Alley Bistro, night ${this.tonight.n}` : `Tiệm Ăn Đêm Hẻm Nhỏ, đêm ${this.tonight.n}`;
    const lines = [title, '', ...writeDiaryLines(this.tonight, lang)];
    if (this.tonight.me) lines.push(this.tonight.me);
    lines.push('', `${t(lang, 'diary_income')} ${formatMoney(this.tonight.c)}`);
    if (this.platform.shouldAllowExternalLinks()) lines.push('https://thanhlampro1012.github.io/Tiem_An_Dem_Hem_Nho/');
    const failed = isEn ? 'Couldn’t copy. Select the page and copy it by hand.' : 'Chưa chép được. Bạn bôi đen trang rồi chép tay nha.';
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(lines.join('\n')).then(
        () => this.showToast(isEn ? 'Copied. Paste it to a friend.' : 'Chép rồi. Dán cho bạn bè đọc đi.'),
        () => this.showToast(failed)
      );
    } else {
      this.showToast(failed);
    }
  }

  private readDiaryNote(): string {
    const input = document.getElementById('diary-note') as HTMLInputElement | null;
    return cleanDiaryNote(input?.value ?? '');
  }

  private async handleClaimDoubleShiftReward(): Promise<void> {
    const earnedRef = this.lastSummaryWasEndless ? this.endlessCoinsInRun : this.coinsEarnedInShift;
    if (this.rewardClaimedThisShift || this.rewardRequestPending || earnedRef <= 0) {
      return;
    }
    this.rewardRequestPending = true;
    const rewardSnapshot = this.lastSummaryWasEndless ? Math.min(earnedRef, 300) : earnedRef;
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (btnReward) {
      btnReward.disabled = true;
      btnReward.textContent =
        this.save.language === 'en' ? 'One moment' : 'Chờ chút';
    }
    try {
      const ok = await this.platform.requestRewardedBreak(
        () => this.audio.suspendForAd(),
        () => this.audio.resumeFromAd(),
        false
      );
      if (ok) {
        this.rewardClaimedThisShift = true;
        this.save.coins += rewardSnapshot;
        if (!this.lastSummaryWasEndless && rewardSnapshot * 2 > this.save.bestShiftCoins) {
          this.save.bestShiftCoins = rewardSnapshot * 2;
        }
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        if (btnReward) {
          btnReward.disabled = true;
          btnReward.textContent = this.save.language === 'en' ? `Got ${formatMoney(rewardSnapshot)} more` : `Đã nhận thêm ${formatMoney(rewardSnapshot)}`;
        }
      } else if (btnReward) {
        btnReward.disabled = false;
        btnReward.textContent = this.rewardLabel(rewardSnapshot);
      }
    } finally {
      this.rewardRequestPending = false;
    }
  }

  private startNextNightShift(): void {
    if (this.rewardRequestPending) return;
    this.shiftModalOpen = false;
    document.getElementById('shift-summary-modal')?.classList.add('hidden');
    // Chỉ tăng số Đêm khi hoàn thành một ca đêm tiêu chuẩn (không cho bật/tắt Endless 0 khách để skip đêm!)
    if (!this.lastSummaryWasEndless) {
      this.tonight.me = this.readDiaryNote();
      this.save.diary = [...this.save.diary, this.tonight].slice(-DIARY_MAX_NIGHTS);
      this.save.nightNumber += 1;
      if (this.save.alleyFeastActiveNight < this.save.nightNumber) {
        this.save.alleyFeastActiveNight = 0;
      }
    }
    this.lastSummaryWasEndless = false;
    this.resetShiftCounters();
    this.save = this.saveManager.save(this.save);
    this.rollDailySpecialStation();
    this.bistro3d?.resetForNewShift();
    this.checkAndClaimAchievements(true);
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.updateTopHud();
    this.lastFocusedBeforeModal = null;
    this.shutter.focusHandle();
  }

  private updateTopHud(): void {
    const coinsEl = document.getElementById('hud-coins');
    const levelEl = document.getElementById('hud-level');
    const clockEl = document.getElementById('hud-night-clock');
    const btnAudio = document.getElementById('btn-audio-toggle');
    const btnAmbience = document.getElementById('btn-ambience-toggle');
    const btnSandbox = document.getElementById('btn-sandbox-toggle');
    const btnLock = document.getElementById('btn-lock-mouse');
    const isEn = this.save.language === 'en';

    if (coinsEl) coinsEl.textContent = formatMoney(this.save.coins);
    const streakEl = document.getElementById('hud-streak');
    if (streakEl) {
      const n = this.shiftCurrentStreak;
      streakEl.textContent = n >= 3 ? (isEn ? `${n} happy in a row` : `${n} khách vui liền`) : '';
    }
    if (levelEl) levelEl.textContent = isEn ? `Skill ${this.save.level}` : `Tay nghề bậc ${this.save.level}`;
    const levelBar = document.getElementById('hud-level-bar');
    if (levelBar) {
      const from = this.save.level > 1 ? getNextLevelXp(this.save.level - 1) : 0;
      const to = getNextLevelXp(this.save.level);
      const part = this.save.level >= 15 || to <= from ? 1 : (this.save.xp - from) / (to - from);
      levelBar.style.width = `${Math.round(Math.min(1, Math.max(0, part)) * 100)}%`;
    }
    if (clockEl) clockEl.textContent = `${t(this.save.language, 'shutter_day')} ${this.save.nightNumber}`;
    const timeEl = document.getElementById('hud-time');
    if (timeEl) {
      if (this.endlessMode) {
        timeEl.textContent = isEn ? 'till dawn' : 'tới sáng';
      } else {
        const prog = Math.min(1, this.ordersCompletedInShift / ORDERS_PER_NIGHT_SHIFT);
        const totalMinutes = Math.round(17 * 60 + 30 + prog * 510);
        const hh = Math.floor(totalMinutes / 60) % 24;
        const mm = totalMinutes % 60;
        timeEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      }
    }
    this.syncShutterNote();
    if (btnAudio) {
      btnAudio.textContent = t(this.save.language, this.save.audioEnabled ? 'hud_asmr_on' : 'hud_asmr_off');
      btnAudio.setAttribute?.('aria-pressed', String(this.save.audioEnabled));
    }
    if (btnAmbience) {
      btnAmbience.textContent = t(this.save.language, this.save.ambienceEnabled ? 'hud_ambience_on' : 'hud_ambience_off');
      btnAmbience.setAttribute?.('aria-pressed', String(this.save.ambienceEnabled));
    }
    if (btnLock) {
      btnLock.textContent = t(this.save.language, this.isPointerLockedUi ? 'hud_unlock_mouse' : 'hud_lock_mouse');
    }
    if (btnSandbox) {
      btnSandbox.style.display = isSandboxToggleAvailable(this.save.level) ? 'inline-flex' : 'none';
      btnSandbox.textContent = t(this.save.language, this.save.sandboxUnlockAll ? 'hud_sandbox_on' : 'hud_sandbox_off');
      btnSandbox.setAttribute?.('aria-pressed', String(this.save.sandboxUnlockAll));
    }
    const eventBadge = document.getElementById('hud-night-event-badge');
    if (eventBadge) {
      eventBadge.textContent = `${t(this.save.language, 'special_prefix')}: ${lowerFirst(this.getStationLabel(this.getCurrentSpecialStation()))}.`;
    }

    // Chấm vàng gợi ý trên Menu & nút Quán khi người chơi đủ Xu mua nâng cấp Decor / Bé Phụ Bếp mới
    const hasAffordableDecor = DECOR_UPGRADES_CONFIG.some(
      (u) =>
        !this.save.ownedUpgrades.includes(u.id) &&
        u.unlockLevel <= this.save.level &&
        this.save.coins >= u.cost
    );
    const helperUnlocked = this.save.level >= 6 || this.save.ownedUpgrades.length >= 3;
    const nextHelperCost = HELPER_UPGRADE_COSTS[this.save.helperLevel] ?? 999999;
    const hasAffordableHelper = helperUnlocked && this.save.helperLevel < 3 && this.save.coins >= nextHelperCost;
    const canBuyUpgrade = hasAffordableDecor || hasAffordableHelper;
    for (const dotId of ['game-menu', 'btn-open-shop']) {
      const el = document.getElementById(dotId);
      if (!el) continue;
      if (canBuyUpgrade) el.classList.add('has-affordable');
      else el.classList.remove('has-affordable');
    }
  }

  private openRecipeDialogSafely(): void {
    const game = this.bistro3d;
    if (!game) return;
    const choices = game.recipeChoices();
    if (!choices.length) return;
    this.releasePointerLock();
    const opened = openRecipePicker(
      choices,
      (dish) => game.startRecipe(dish),
      () => {
        this.resumePlayIfClear();
      },
      this.save.manualRecipeMode,
      this.save.language
    );
    if (opened) {
      this.platform.gameplayStop();
    }
  }

  private handleKitchenBonus(coins: number, xp: number, reason: string): void {
    const prevLevel = this.save.level;
    this.save.coins += coins;
    this.save.xp += xp;
    this.save.level = computeLevelFromXp(this.save.xp);
    this.coinsEarnedInShift += coins;
    if (this.endlessMode) {
      this.endlessCoinsInRun += coins;
      if (this.endlessCoinsInRun > this.save.endlessBestCoins) {
        this.save.endlessBestCoins = this.endlessCoinsInRun;
      }
    }
    this.save = this.saveManager.save(this.save);
    if (this.save.level > prevLevel) {
      this.bistro3d?.syncUpgradesAndUnlocks();
      this.renderQuickStationButtons();
      this.checkAndClaimAchievements(true);
      this.announceLevelUp();
    } else {
      this.showToast(reason);
    }
    this.updateTopHud();
  }

  private renderOrderTicketsRail(tickets: readonly OrderTicketSummary[]): void {
    const rail = document.getElementById('order-tickets-rail');
    if (!rail) return;
    const seen = new Set<string>();
    for (const tk of tickets) {
      const key = `${tk.tableIndex}_${tk.orderId}`;
      seen.add(key);
      let card = this.ticketCards.get(key);
      const sig = `${tk.tableLabel}|${tk.customerName}|${tk.items.map((it) => `${it.shortName},${it.note},${it.done ? 1 : 0}`).join('|')}`;
      if (!card) {
        card = document.createElement('button');
        card.type = 'button';
        card.className = `slip peg-${tk.tableIndex % 4}`;
        card.addEventListener('click', () => this.bistro3d?.handleOrderTicketClick(tk.tableIndex));
        this.ticketCards.set(key, card);
        rail.appendChild(card);
      }
      if (card.dataset['sig'] !== sig) {
        card.dataset['sig'] = sig;
        this.fillTicket(card, tk);
      }
      card.classList.toggle('vip', tk.isVip);
      card.classList.toggle('urgent', tk.urgent);
      card.style.setProperty('--wait', String(tk.zenMode ? 1 : tk.patiencePct / 100));
    }
    for (const [key, card] of this.ticketCards) {
      if (seen.has(key)) continue;
      this.ticketCards.delete(key);
      card.remove();
    }
  }

  private fillTicket(card: HTMLButtonElement, tk: OrderTicketSummary): void {
    card.replaceChildren();
    const head = document.createElement('span');
    head.className = 'slip-head';
    head.textContent = `${tk.tableLabel}, ${tk.customerName}`;
    card.appendChild(head);
    for (const it of tk.items) {
      const row = document.createElement('span');
      row.className = `slip-dish${it.done ? ' done' : ''}`;
      row.textContent = it.shortName;
      card.appendChild(row);
      if (it.note && !it.done) {
        const note = document.createElement('span');
        note.className = 'slip-note';
        note.textContent = it.note;
        card.appendChild(note);
      }
    }
    const wait = document.createElement('i');
    wait.className = 'slip-wait';
    card.appendChild(wait);
  }

  private renderActionPrompt(prompt: ActionPromptState): void {
    const choose = document.getElementById('btn-recipe');
    if (choose) {
      choose.hidden = !prompt.canChoose || (!this.save.manualRecipeMode && !this.counterModeActive);
    }
    const btn = document.getElementById('btn-action-primary');
    if (btn) {
      btn.hidden = !prompt.ready;
      btn.textContent = prompt.label;
      if (prompt.ready) btn.classList.add('ready');
      else btn.classList.remove('ready');
    }
    const ch = document.getElementById('fps-crosshair');
    if (ch) {
      if (prompt.ready) ch.classList.add('ready');
      else ch.classList.remove('ready');
    }
    const rp = document.getElementById('fps-reticle-prompt');
    if (rp) {
      if (prompt.ready && prompt.label) {
        rp.textContent = prompt.label;
        rp.classList.add('visible');
      } else {
        rp.classList.remove('visible');
      }
    }
  }

  private renderCounterPrepBar(prep: CounterPrepState | null): void {
    const bar = document.getElementById('counter-prep-bar');
    const lockCounterUi = Boolean(prep) && this.streetViewMode;
    this.counterModeActive = lockCounterUi;
    if (typeof document !== 'undefined' && document.body?.classList) {
      if (lockCounterUi) document.body.classList.add('counter-mode');
      else document.body.classList.remove('counter-mode');
    }
    if (!bar) return;
    if (!prep) {
      bar.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    const titleEl = document.getElementById('counter-prep-title');
    if (titleEl) {
      titleEl.textContent = prep.dishLabel || prep.stationName;
    }
    const hintEl = document.getElementById('counter-prep-hint');
    if (hintEl) {
      hintEl.textContent = prep.hint;
    }
    const trackEl = document.getElementById('counter-heat-track');
    const goldEl = document.getElementById('counter-heat-golden');
    const fillEl = document.getElementById('counter-heat-fill');
    if (trackEl && goldEl && fillEl) {
      const isHeat = prep.stationId === 'grill' || prep.stationId === 'fryer';
      const isPourStep = !isHeat && prep.step === 2;
      goldEl.style.display = isHeat || isPourStep ? 'block' : 'none';
      if (isHeat) {
        const gBonus = computeUpgradeBonuses(this.save.ownedUpgrades).goldenZoneBonus;
        const idealMin = prep.stationId === 'grill' ? 68 : 70;
        const idealMax = prep.stationId === 'grill' ? 88 : 90;
        const gLeft = Math.max(40, Math.round(idealMin - gBonus * 0.5));
        const gWidth = Math.min(100 - gLeft, Math.round(idealMax - idealMin + gBonus));
        goldEl.style.left = `${gLeft}%`;
        goldEl.style.width = `${gWidth}%`;
      } else if (isPourStep) {
        goldEl.style.left = '25%';
        goldEl.style.width = '60%';
      }
      fillEl.style.width = `${prep.progressPct}%`;
      fillEl.className = `counter-heat-fill is-${prep.status}`;
    }
    const choose = document.getElementById('btn-counter-recipe');
    if (choose) choose.hidden = !prep.canChoose;
    const stepBtn = document.getElementById('btn-counter-step');
    if (stepBtn) {
      stepBtn.textContent = prep.primaryLabel;
      stepBtn.className = `counter-step-btn${prep.status === 'golden' ? ' golden' : prep.status === 'burnt' ? ' burnt' : ''}`;
    }
  }

  private showCustomerWhisper(speaker: string, quote: string, durationMs = 4600): void {
    const el = document.getElementById('customer-whisper-bar');
    if (!el) return;
    if (this.whisperTimeoutId !== null) {
      window.clearTimeout(this.whisperTimeoutId);
    }
    el.innerHTML = '';
    const sp = document.createElement('span');
    sp.className = 'whisper-speaker';
    sp.textContent = speaker;
    const qt = document.createElement('span');
    qt.className = 'whisper-quote';
    qt.textContent = quote;
    el.appendChild(sp);
    el.appendChild(qt);
    el.classList.add('visible');
    this.whisperTimeoutId = window.setTimeout(() => {
      el.classList.remove('visible');
      this.whisperTimeoutId = null;
    }, durationMs);
  }

  /** Mỗi lần một mẩu tin; tin tới sau thì xếp hàng, tối đa hai tin chờ. */
  private showToast(msg: string): void {
    const el = document.getElementById('toast-banner');
    if (!el || !msg) return;
    if (this.toastTimeoutId !== null) {
      if (el.textContent === msg || this.toastQueue.includes(msg)) return;
      if (this.toastQueue.length >= 2) this.toastQueue.shift();
      this.toastQueue.push(msg);
      return;
    }
    el.textContent = msg;
    el.classList.add('visible');
    const readMs = Math.min(5200, Math.max(2200, 1500 + msg.length * 42));
    this.toastTimeoutId = window.setTimeout(() => {
      this.toastTimeoutId = null;
      el.classList.remove('visible');
      const next = this.toastQueue.shift();
      if (next) this.showToast(next);
    }, readMs);
  }

  public dispose(): void {
    this.shutter.dispose();
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
    if (this.whisperTimeoutId !== null) {
      window.clearTimeout(this.whisperTimeoutId);
      this.whisperTimeoutId = null;
    }
    this.cleanupFocusLifecycle?.();
    this.cleanupFocusLifecycle = null;
    this.cleanupBackButton?.();
    this.cleanupBackButton = null;
    for (const off of this.eventCleanups) off();
    this.eventCleanups = [];
    this.bistro3d?.dispose();
    this.bistro3d = null;
    this.audio.dispose();
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.addEventListener('DOMContentLoaded', () => {
    const app = new MidnightAlley3DApp();
    window.addEventListener('pagehide', (evt) => {
      if (!evt.persisted) {
        app.dispose();
      }
    });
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

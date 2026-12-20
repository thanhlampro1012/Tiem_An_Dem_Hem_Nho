import './styles/app.css';
import { openRecipePicker } from './stations/RecipePicker.ts';
import { ProceduralAsmrAudio } from './audio/ProceduralAsmrAudio.ts';
import { CUSTOMERS_STORY_CONFIG } from './data/CustomersStoryConfig.ts';
import {
  isSandboxToggleAvailable
} from './data/DecorUpgradesConfig.ts';
import { applyStaticDomLanguage, t } from './data/I18n.ts';
import {
  computeDailySpecialBonus,
  getNightEventForNight,
  pickDailySpecialStation
} from './data/NightEventsConfig.ts';
import { renderShiftSummaryStats, renderShopModalContent } from './ui/ShopAndModalsUI.ts';
import { STATIONS_META } from './data/RecipesConfig.ts';
import { Bistro3DGame } from './engine3d/Bistro3DGame.ts';
import type {
  ActionPromptState,
  CounterPrepState,
  HeldDishItem,
  OrderTicketSummary,
  QuickStationChoice,
  TableOutcomeEvent
} from './engine3d/Bistro3DGame.ts';
import { PlatformBridge } from './platform/PlatformBridge.ts';
import {
  advanceNightQuests,
  computeLevelFromXp,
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

const STATION_LABELS: Record<StationId, string> = {
  noodle: 'Mì',
  grill: 'Nướng',
  fryer: 'Chiên',
  drink: 'Nước'
};

const STATION_SVG_ICONS: Record<StationId, string> = {
  noodle:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 12h16a8 8 0 0 1-16 0Z"/><path d="M8 12V6M12 12V5M16 12V7M7 20h10"/></svg>',
  grill:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 3c2 3 5 5.2 5 9a5 5 0 1 1-10 0c0-2.5 1.5-4.8 3-6.5 0 2 1 3 2 3.5Z"/><path d="M5 20h14"/></svg>',
  fryer:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 10h16l-2 9H6l-2-9Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>',
  drink:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 8h10l-1.3 12H8.3L7 8Z"/><path d="M6 8h12M13 8l2-5h3"/></svg>'
};

export class MidnightAlley3DApp {
  private saveManager = new SaveManager();
  private save: SaveDataV1;
  private audio: ProceduralAsmrAudio;
  private platform = new PlatformBridge();
  private bistro3d: Bistro3DGame | null = null;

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
  private recipePicker = document.getElementById('recipe-picker') as HTMLDialogElement | null;
  private rewardClaimedThisShift = false;
  private rewardRequestPending = false;
  private resetConfirmArmed = false;
  private streetViewMode = true;
  private photoMode = false;
  private counterModeActive = false;
  private toastTimeoutId: number | null = null;
  private whisperTimeoutId: number | null = null;
  private welcomePillTimeoutId: number | null = null;
  private activePressedButton: HTMLElement | null = null;
  private onboardingStep = 0;
  private endlessMode = false;
  private endlessServedInRun = 0;
  private endlessCoinsInRun = 0;
  private alleyFeastActiveThisNight = false;
  private lastSummaryWasEndless = false;
  private cleanupFocusLifecycle: (() => void) | null = null;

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

    void this.platform.init();
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.renderHeldDishesBar([], this.bistro3d?.getMaxCarry() ?? 2);
    this.syncSettingsControls();
    this.updateOnboardingPill();
    this.updateTopHud();

    const welcomePill = document.getElementById('welcome-sound-pill');
    if (welcomePill) {
      if (!this.save.onboardingDone) {
        welcomePill.classList.add('hidden');
      } else {
        this.welcomePillTimeoutId = window.setTimeout(() => {
          welcomePill.classList.add('hidden');
          this.welcomePillTimeoutId = null;
        }, 4500);
      }
    }

    this.platform.gameplayStart();
  }

  private init3DViewport(): void {
    const viewport = document.getElementById('bistro-3d-viewport');
    const overlay = document.getElementById('world-overlay-layer');
    if (!viewport || !overlay) return;

    try {
      this.bistro3d = new Bistro3DGame(viewport, overlay, this.audio, this.platform, {
        getSave: () => this.save,
        isPaused: () => Boolean(this.recipePicker?.open) || this.shopModalOpen || this.shiftModalOpen || this.guideModalOpen,
        isRainstormRush: () => this.isRainstormRush(),
        isEndlessMode: () => this.endlessMode,
        isAlleyFeastActive: () => this.alleyFeastActiveThisNight,
        onRequestOpenRecipePicker: () => this.openRecipeDialogSafely(),
        getOrdersCompletedInShift: () => this.ordersCompletedInShift,
        getOrdersPerShift: () => ORDERS_PER_NIGHT_SHIFT,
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
          const btn = document.getElementById('btn-lock-mouse');
          if (btn) btn.textContent = locked ? 'Thả chuột' : 'Khóa chuột';
        },
        onOrderTicketsChanged: (tickets) => this.renderOrderTicketsRail(tickets),
        onQuickChoicesChanged: (stationId, choices) => this.renderQuickRecipeStrip(stationId, choices),
        onKitchenBonus: (coins, xp, reason) => this.handleKitchenBonus(coins, xp, reason)
      });
    } catch {
      const card = document.createElement('div');
      card.className = 'webgl-fallback-card';
      const title = document.createElement('strong');
      title.textContent = 'Trình duyệt chưa bật tăng tốc đồ họa WebGL 3D';
      const desc = document.createElement('p');
      desc.textContent =
        'Hãy bật Hardware Acceleration hoặc mở game bằng Chrome, Edge hoặc Safari mới nhất để trải nghiệm không gian 3D mượt mà nhất.';
      card.appendChild(title);
      card.appendChild(desc);
      viewport.appendChild(card);
    }
  }

  private markUserInteracted(): void {
    this.audio.unlockOnUserGesture();
    document.getElementById('welcome-sound-pill')?.classList.add('hidden');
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

    zone.addEventListener('pointerdown', (evt) => {
      evt.stopPropagation();
      this.markUserInteracted();
      activePointerId = evt.pointerId;
      zone.setPointerCapture?.(evt.pointerId);
      updateFromClientPos(evt.clientX, evt.clientY);
    });

    zone.addEventListener('pointermove', (evt) => {
      if (activePointerId === null || evt.pointerId !== activePointerId) return;
      updateFromClientPos(evt.clientX, evt.clientY);
    });

    zone.addEventListener('pointerup', (evt) => {
      if (evt.pointerId === activePointerId) resetKnob();
    });
    zone.addEventListener('pointercancel', () => resetKnob());
    window.addEventListener('blur', () => resetKnob());
  }

  private bindGlobalEvents(): void {
    const menu = document.getElementById('game-menu') as HTMLDetailsElement | null;
    window.addEventListener('click', (evt) => {
      if (menu?.open && evt.target instanceof Element && !evt.target.closest('#game-menu summary')) {
        menu.open = false;
      }
    });

    window.addEventListener(
      'pointerdown',
      (evt) => {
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
    window.addEventListener('pointerup', () => this.clearActivePointerPress(), { passive: true });
    window.addEventListener('pointercancel', () => this.clearActivePointerPress(), { passive: true });
    window.addEventListener('blur', () => this.clearActivePointerPress());

    // Phím tắt máy tính (WASD hoàn toàn cho di chuyển; phím B mở Quán & Cài Đặt)
    window.addEventListener('keydown', (evt) => {
      if (this.recipePicker?.open) return;
      const activeTag = document.activeElement?.tagName ?? '';
      const isTextInputFocused = activeTag === 'INPUT' || activeTag === 'TEXTAREA';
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
      this.showToast('Đã đặt lại góc nhìn Toàn Cảnh.');
    });

    const btnSandbox = document.getElementById('btn-sandbox-toggle');
    if (btnSandbox) {
      btnSandbox.style.display = isSandboxToggleAvailable(this.save.level) ? 'inline-flex' : 'none';
      btnSandbox.addEventListener('click', () => {
        if (!isSandboxToggleAvailable(this.save.level)) return;
        this.save.sandboxUnlockAll = !this.save.sandboxUnlockAll;
        this.save = this.saveManager.save(this.save);
        this.ordersCompletedInShift = 0;
        this.coinsEarnedInShift = 0;
        this.servedPassInShift = 0;
        this.perfectInShift = 0;
        this.tipsInShift = 0;
        this.comboBonusInShift = 0;
        this.bistro3d?.resetForNewShift();
        this.refreshNightQuests();
        this.renderQuickStationButtons();
        this.updateTopHud();
        this.showToast(
          this.save.sandboxUnlockAll
            ? 'Đã mở đủ 4 Trạm 3D và đơn Combo.'
            : 'Đã quay về Chế độ Cày cấp tiêu chuẩn.'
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
    document.getElementById('btn-close-shop')?.addEventListener('click', () => this.closeShopModal());
    const shopModalEl = document.getElementById('shop-modal');
    shopModalEl?.addEventListener('click', (evt) => {
      if (evt.target === shopModalEl && this.shopModalOpen) this.closeShopModal();
    });

    document.getElementById('btn-preset-high')?.addEventListener('click', () => this.applyPerfPreset('high'));
    document.getElementById('btn-preset-balanced')?.addEventListener('click', () => this.applyPerfPreset('balanced'));
    document.getElementById('btn-preset-low')?.addEventListener('click', () => this.applyPerfPreset('low'));

    document.getElementById('btn-toggle-fps')?.addEventListener('click', () => {
      this.save.fpsCap = this.save.fpsCap === 60 ? 30 : 60;
      this.commitPerformanceChange(`Đã đặt giới hạn khung hình: ${this.save.fpsCap} FPS.`);
    });
    document.getElementById('btn-toggle-dpr')?.addEventListener('click', () => {
      const idx = DPR_STEPS.indexOf(this.save.dprCap);
      const next = DPR_STEPS[(idx + 1) % DPR_STEPS.length] ?? 1.5;
      this.save.dprCap = next;
      this.commitPerformanceChange(`Độ nét 3D (DPR): ${next}x.`);
    });
    document.getElementById('btn-toggle-shadows')?.addEventListener('click', () => {
      this.save.shadows3d = !this.save.shadows3d;
      this.commitPerformanceChange(
        this.save.shadows3d ? 'Đã bật bóng đổ thời gian thực 3D.' : 'Đã tắt bóng đổ 3D để tăng tốc GPU.'
      );
    });
    document.getElementById('btn-toggle-weather')?.addEventListener('click', () => {
      this.save.weatherFx = !this.save.weatherFx;
      this.commitPerformanceChange(
        this.save.weatherFx ? 'Đã bật mưa đêm, gợn nước và khói bếp 3D.' : 'Đã tắt hiệu ứng thời tiết 3D để tiết kiệm pin.'
      );
    });
    document.getElementById('btn-toggle-fps-hud')?.addEventListener('click', () => {
      this.save.showFpsHud = !this.save.showFpsHud;
      this.commitPerformanceChange(
        this.save.showFpsHud ? 'Đang hiển thị bộ đo FPS thực tế.' : 'Đã ẩn bộ đo FPS.'
      );
    });
    document.getElementById('btn-toggle-zen')?.addEventListener('click', () => {
      this.save.zenMode = !this.save.zenMode;
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.updateTopHud();
      this.showToast(
        this.save.zenMode
          ? 'Đã bật Chế độ Thư Giãn (Zen) — khách không mất kiên nhẫn.'
          : 'Đã tắt Chế độ Thư Giãn — quay lại nhịp quán tiêu chuẩn.'
      );
    });
    document.getElementById('btn-cycle-radio')?.addEventListener('click', () => {
      const idx = RADIO_CHANNELS.indexOf(this.save.radioChannel);
      this.save.radioChannel = RADIO_CHANNELS[(idx + 1) % RADIO_CHANNELS.length] ?? 'rain_night';
      this.audio.setRadioChannel(this.save.radioChannel);
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.showToast(t(this.save.language, `radio_${this.save.radioChannel}`));
    });
    document.getElementById('btn-cycle-theme')?.addEventListener('click', () => {
      const idx = BISTRO_THEMES.indexOf(this.save.bistroTheme);
      this.save.bistroTheme = BISTRO_THEMES[(idx + 1) % BISTRO_THEMES.length] ?? 'warm_alley';
      this.save = this.saveManager.save(this.save);
      this.syncSettingsControls();
      this.showToast(t(this.save.language, `theme_${this.save.bistroTheme}`));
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
      this.updateTopHud();
      if (this.shopModalOpen) this.openShopModal();
    });
    document.getElementById('btn-toggle-endless')?.addEventListener('click', () => {
      const unlocked =
        this.save.level >= 12 || this.save.nightNumber >= 8 || this.save.sandboxUnlockAll;
      if (!this.endlessMode && !unlocked) {
        this.showToast('Mở Thâu Đêm Vô Tận ở Cấp 12, Đêm 8 hoặc khi bật Thử 4 Trạm.');
        return;
      }
      this.endlessMode = !this.endlessMode;
      this.endlessServedInRun = 0;
      this.endlessCoinsInRun = 0;
      this.ordersCompletedInShift = 0;
      this.coinsEarnedInShift = 0;
      this.servedPassInShift = 0;
      this.perfectInShift = 0;
      this.tipsInShift = 0;
      this.comboBonusInShift = 0;
      this.bistro3d?.resetForNewShift();
      this.syncSettingsControls();
      this.updateTopHud();
      this.showToast(
        this.endlessMode
          ? 'Đã bật Thâu Đêm Vô Tận — đón khách không ngừng nghỉ!'
          : 'Đã quay lại ca đêm tiêu chuẩn (8 lượt khách).'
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
        this.save.manualRecipeMode
          ? 'Đã bật Đầu Bếp Thật — tự chọn nguyên liệu tại bếp (+15% Xu khi chuẩn >=90%).'
          : 'Đã tắt Đầu Bếp Thật — quay lại chế độ tự chọn công thức 1 chạm.'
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
    if (!active) {
      this.showToast('Đã thoát Chế độ Ngắm Cảnh & Chụp Ảnh.');
    }
  }

  private handleCapturePhotoPng(): void {
    const dataUrl = this.bistro3d?.captureSnapshotDataUrl() ?? null;
    if (!dataUrl) {
      this.showToast('Không thể chụp ảnh khi WebGL chưa kích hoạt.');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `tiem_an_dem_3d_dem_${this.save.nightNumber}.png`;
    a.click?.();
    this.setPhotoMode(false);
    this.showToast('Đã lưu ảnh chụp quán ăn đêm 3D (PNG) về máy.');
  }

  private handleToggleCameraView(): void {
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
    this.showToast(
      this.streetViewMode
        ? 'Đã chuyển sang góc Toàn Cảnh 360°.'
        : 'Đã quay về góc Nhập Vai trực tiếp (1st-Person).'
    );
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
    const label =
      preset === 'low'
        ? 'Đã bật chế độ Máy Yếu (30 FPS, DPR 1x, tắt Bloom, bóng đổ & mưa/blur).'
        : preset === 'balanced'
        ? 'Đã bật chế độ Cân Bằng (60 FPS, DPR 1.5x).'
        : 'Đã bật chế độ Điện Ảnh (60 FPS, DPR 2x, Bloom, bóng đổ & mưa đầy đủ).';
    this.commitPerformanceChange(label);
  }

  private commitPerformanceChange(toastMsg: string): void {
    this.save = this.saveManager.save(this.save);
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);
    this.syncSettingsControls();
    this.showToast(toastMsg);
  }

  private isRainstormRush(): boolean {
    if (this.endlessMode) return (this.endlessServedInRun % 10) >= 6;
    return getNightEventForNight(this.save.nightNumber).rainBias;
  }

  private getCurrentSpecialStation(): StationId {
    const unlocked = getUnlockedStations(this.save.level, this.save.sandboxUnlockAll);
    return pickDailySpecialStation(this.save.nightNumber, unlocked);
  }

  private updateOnboardingPill(): void {
    const pill = document.getElementById('onboarding-guide-pill');
    const txt = document.getElementById('onboarding-step-text');
    if (!pill || !txt) return;
    if (this.save.onboardingDone) {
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
    const regularTipBonus = prevVisits >= 3 ? Math.round(evt.tipCoins * 0.15) : 0;
    const eventTipBonus =
      evt.isPass && !nightEvent.rainBias && nightEvent.tipBonusPct > 0
        ? Math.round(evt.tipCoins * (nightEvent.tipBonusPct / 100))
        : 0;
    const dailySpecialBonus = computeDailySpecialBonus(order, specialStation, evt.isPass, evt.earnedCoins);
    const rainBonus = evt.isPass && this.isRainstormRush() ? Math.round(evt.earnedCoins * 0.15) : 0;
    const chefMasteryBonus =
      this.save.manualRecipeMode && evt.isPass && evt.accuracyScore >= 90
        ? Math.round(evt.earnedCoins * 0.15)
        : 0;
    const custProfile = CUSTOMERS_STORY_CONFIG.find((c) => c.id === order.customerId);
    const favorites = custProfile?.favoriteDishLabel.split('•').map((s) => s.trim()) ?? [];
    const hasFavoriteDish = evt.isPass && evt.accuracyScore === 100 && favorites.length > 0 &&
      order.items.some((it) => favorites.every((name) => it.label.includes(name)));
    const favBonus = hasFavoriteDish ? Math.round(evt.earnedCoins * 0.1) : 0;

    this.save.currentStreak = evt.isPass ? this.save.currentStreak + 1 : 0;
    if (this.save.currentStreak > this.save.bestStreak) {
      this.save.bestStreak = this.save.currentStreak;
    }
    const streakPct = this.save.currentStreak >= 2 ? Math.min(15, (this.save.currentStreak - 1) * 3) : 0;
    const streakBonus = streakPct > 0 ? Math.round(evt.earnedCoins * (streakPct / 100)) : 0;

    const totalTips = evt.tipCoins + regularTipBonus + streakBonus + eventTipBonus;
    const totalSpecialBonus =
      evt.comboBonusCoins + evt.vipBonusCoins + rainBonus + favBonus + dailySpecialBonus + chefMasteryBonus;
    let totalEarned = evt.earnedCoins + totalTips + totalSpecialBonus;
    const feastXpBonus = this.alleyFeastActiveThisNight ? Math.round(evt.earnedXp * 0.25) : 0;
    let totalXp = evt.earnedXp + Math.round(evt.earnedXp * (nightEvent.xpBonusPct / 100)) + feastXpBonus;

    const finishedQuests = advanceNightQuests(this.nightQuests, {
      isPass: evt.isPass,
      accuracyScore: evt.accuracyScore,
      isCombo: order.isCombo,
      goldenZoneHits: evt.goldenZoneHits,
      patienceRatio01: evt.patienceRatio01,
      currentStreak: this.save.currentStreak
    });
    for (const q of finishedQuests) {
      totalEarned += q.rewardCoins;
      totalXp += q.rewardXp;
      this.showToast(`Hoàn thành nhiệm vụ "${q.title}" (+${q.rewardCoins} Xu).`);
    }
    this.renderNightQuestsBar();

    const prevLevel = this.save.level;
    this.save.coins += totalEarned;
    this.save.xp += totalXp;
    this.save.level = computeLevelFromXp(this.save.xp);
    this.save.totalServed += 1;
    const newVisits = prevVisits + 1;
    this.save.customerVisits[order.customerId] = newVisits;
    if (custProfile) {
      const unlockedStory = custProfile.storyMilestones.find((m) => m.visitsRequired === newVisits);
      if (unlockedStory) {
        this.showCustomerWhisper(`Ký ức mới · ${custProfile.name}`, unlockedStory.memoryNote, 6200);
      }
    }
    if (evt.isPass && evt.accuracyScore >= 90) {
      this.save.perfectServed += 1;
      this.perfectInShift += 1;
      this.save.customerPerfects[order.customerId] = (this.save.customerPerfects[order.customerId] ?? 0) + 1;
    }

    this.coinsEarnedInShift += totalEarned;
    if (evt.isPass) this.servedPassInShift += 1;
    this.tipsInShift += totalTips;
    this.comboBonusInShift += totalSpecialBonus;
    this.ordersCompletedInShift += 1;
    if (this.endlessMode) {
      this.endlessServedInRun += 1;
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
      this.showToast(`Lên Cấp ${this.save.level} — mở khóa thêm Trạm bếp và Decor 3D mới.`);
    }

    this.checkAndClaimAchievements(true);
    this.updateTopHud();

    if (!this.endlessMode && this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    }
  }

  private handleCustomerWalkOut(_customerId: string): void {
    this.save.currentStreak = 0;
    this.ordersCompletedInShift += 1;
    this.save = this.saveManager.save(this.save);
    this.updateTopHud();
    this.showToast('Khách đợi lâu nên rời quán. Bạn có thể bật Thư Giãn (Zen) trong Cài đặt.');
    if (!this.endlessMode && this.ordersCompletedInShift >= ORDERS_PER_NIGHT_SHIFT) {
      this.openEndOfNightModal();
    }
  }

  private renderQuickStationButtons(): void {
    const bar = document.getElementById('quick-station-bar');
    if (!bar) return;
    bar.innerHTML = '';
    const unlocked = new Set(getUnlockedStations(this.save.level, this.save.sandboxUnlockAll));
    for (const meta of STATIONS_META) {
      const isUnlocked = unlocked.has(meta.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = !isUnlocked;
      btn.className = `quick-station-btn${isUnlocked ? '' : ' locked'}`;
      btn.innerHTML = isUnlocked
        ? `${STATION_SVG_ICONS[meta.id]}<span>${STATION_LABELS[meta.id]}</span>`
        : `<span>Lv.${meta.unlockLevel}</span>`;
      btn.addEventListener('click', () => {
        this.bistro3d?.commandWalkToStation(meta.id);
      });
      bar.appendChild(btn);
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
      list.textContent = `Trên tay: Trống (0/${maxCarry})`;
      return;
    }
    const countSpan = document.createElement('span');
    countSpan.textContent = `Khay (${held.length}/${maxCarry})`;
    list.appendChild(countSpan);

    for (const dish of held) {
      const chip = document.createElement('span');
      chip.className = `held-dish-chip${dish.isBurnt ? ' burnt' : ''}`;
      const baseLabel = dish.dishLabel || STATION_LABELS[dish.station];
      chip.textContent = dish.isBurnt
        ? `${baseLabel} (Cháy)`
        : dish.isGolden
        ? `${baseLabel} · Chuẩn`
        : baseLabel;
      list.appendChild(chip);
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
    for (const q of this.nightQuests) {
      const chip = document.createElement('span');
      chip.className = `quest-chip${q.claimed ? ' done' : ''}`;
      chip.textContent = q.claimed
        ? `Hoàn thành: ${q.title} (+${q.rewardCoins} Xu)`
        : `${q.title}: ${q.progress}/${q.target} (+${q.rewardCoins} Xu)`;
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
      const names = newlyUnlocked.map((a) => a.title).join(', ');
      this.showToast(`${names} · +${totalAchCoins} xu`);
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

    const btnFps = document.getElementById('btn-toggle-fps');
    if (btnFps) btnFps.textContent = `FPS: ${this.save.fpsCap} FPS`;

    const btnDpr = document.getElementById('btn-toggle-dpr');
    if (btnDpr) btnDpr.textContent = `Độ nét 3D: ${this.save.dprCap}x`;

    const btnShadows = document.getElementById('btn-toggle-shadows');
    if (btnShadows) btnShadows.textContent = this.save.shadows3d ? 'Bóng đổ 3D: Bật' : 'Bóng đổ 3D: Tắt';

    const btnWeather = document.getElementById('btn-toggle-weather');
    if (btnWeather) btnWeather.textContent = this.save.weatherFx ? 'Mưa & Khói 3D: Bật' : 'Mưa & Khói 3D: Tắt';

    const btnFpsHud = document.getElementById('btn-toggle-fps-hud');
    if (btnFpsHud) btnFpsHud.textContent = this.save.showFpsHud ? 'Hiện FPS: Bật' : 'Hiện FPS: Tắt';

    const btnZen = document.getElementById('btn-toggle-zen');
    if (btnZen) btnZen.textContent = this.save.zenMode ? 'Thư Giãn (Zen): Bật' : 'Thư Giãn (Zen): Tắt';

    const btnRadio = document.getElementById('btn-cycle-radio');
    if (btnRadio) btnRadio.textContent = t(this.save.language, `radio_${this.save.radioChannel}`);

    const btnTheme = document.getElementById('btn-cycle-theme');
    if (btnTheme) btnTheme.textContent = t(this.save.language, `theme_${this.save.bistroTheme}`);

    const btnLang = document.getElementById('btn-toggle-lang');
    if (btnLang) btnLang.textContent = t(this.save.language, 'lang_label');

    const btnEndless = document.getElementById('btn-toggle-endless');
    if (btnEndless) btnEndless.textContent = t(this.save.language, this.endlessMode ? 'endless_on' : 'endless_off');

    const btnChefMode = document.getElementById('btn-toggle-chef-mode');
    if (btnChefMode) {
      btnChefMode.textContent = t(this.save.language, this.save.manualRecipeMode ? 'chef_mode_on' : 'chef_mode_off');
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
        () => this.showToast('Đã sao chép mã lưu MAB1 vào bộ nhớ tạm.'),
        () => this.showToast('Đã tạo mã lưu MAB1 trong ô bên dưới.')
      );
    } else {
      this.showToast('Đã tạo mã lưu MAB1 trong ô bên dưới.');
    }
  }

  private handleImportSaveCode(): void {
    const inputEl = document.getElementById('input-save-code') as HTMLInputElement | null;
    const rawCode = inputEl ? inputEl.value : '';
    const imported = importSaveCode(rawCode);
    if (!imported) {
      this.showToast('Mã lưu không hợp lệ hoặc sai chữ ký kiểm tra.');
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
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);

    this.ordersCompletedInShift = 0;
    this.coinsEarnedInShift = 0;
    this.servedPassInShift = 0;
    this.perfectInShift = 0;
    this.tipsInShift = 0;
    this.comboBonusInShift = 0;
    this.bistro3d?.resetForNewShift();

    if (inputEl) inputEl.value = '';
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.updateTopHud();
    this.openShopModal();
    this.showToast(`Khôi phục thành công: Đêm ${this.save.nightNumber} · Cấp ${this.save.level} · ${this.save.coins} Xu.`);
  }

  private handleSafeResetSave(): void {
    const btn = document.getElementById('btn-reset-save');
    if (!this.resetConfirmArmed) {
      this.resetConfirmArmed = true;
      if (btn) btn.textContent = 'Bấm lần nữa để xác nhận xóa lưu';
      return;
    }
    this.resetConfirmArmed = false;
    if (btn) btn.textContent = 'Đặt Lại Tiến Trình Quán';
    this.save = this.saveManager.reset();
    this.audio.setEnabled(this.save.audioEnabled);
    this.audio.setAmbienceEnabled(this.save.ambienceEnabled);
    this.audio.setSfxVolume(this.save.sfxVolume);
    this.audio.setAmbienceVolume(this.save.ambienceVolume);
    this.applyDomLowEndMode();
    this.bistro3d?.applyPerformanceSettings(this.save);

    this.ordersCompletedInShift = 0;
    this.coinsEarnedInShift = 0;
    this.servedPassInShift = 0;
    this.perfectInShift = 0;
    this.tipsInShift = 0;
    this.comboBonusInShift = 0;
    this.bistro3d?.resetForNewShift();
    this.closeShopModal();
    this.refreshNightQuests();
    this.renderQuickStationButtons();
    this.syncSettingsControls();
    this.updateTopHud();
    this.showToast('Đã đặt lại tiến trình quán về Đêm 1 · Cấp 1.');
  }

  private openGuideModal(): void {
    this.releasePointerLock();
    this.bistro3d?.exitCounterMode();
    if (this.photoMode) this.setPhotoMode(false);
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
    if (btnReset) btnReset.textContent = 'Đặt Lại Tiến Trình Quán';
    this.syncSettingsControls();
    this.platform.gameplayStop();

    const modal = document.getElementById('shop-modal');
    const list = document.getElementById('shop-upgrades-list');
    const memList = document.getElementById('customer-memories-list');
    if (!modal || !list || !memList) return;

    const modalBox = modal.querySelector?.('.modal-box') as HTMLElement | null;
    const prevScrollTop = modalBox ? modalBox.scrollTop : 0;

    modal.classList.remove('hidden');
    renderShopModalContent({
      save: this.save,
      listEl: list,
      memListEl: memList,
      achHeadingEl: document.getElementById('achievements-heading'),
      achListEl: document.getElementById('achievements-list'),
      helperBoxEl: document.getElementById('helper-upgrade-box'),
      feastBoxEl: document.getElementById('feast-sink-box'),
      alleyFeastActive: this.alleyFeastActiveThisNight,
      catalogListEl: document.getElementById('menu-catalog-list'),
      onInsufficientCoins: () => {
        this.showToast('Chưa đủ Xu — hãy phục vụ thêm vài lượt khách đêm nhé.');
      },
      onActivateAlleyFeast: (cost) => {
        this.save.coins -= cost;
        this.alleyFeastActiveThisNight = true;
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        this.showToast('Đã mở Tiệc Tri Ân Hẻm Đêm (+20% kiên nhẫn & +25% XP ca này)!');
        this.openShopModal();
      },
      onBuyHelperUpgrade: (cost, nextLevel) => {
        this.save.coins -= cost;
        this.save.helperLevel = nextLevel;
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        this.showToast(`Đã nâng cấp Bé Phụ Bếp lên Cấp ${nextLevel}/3!`);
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
          this.showToast(`Đã lắp đặt ${upgradeName} vào không gian 3D.`);
        }
        this.openShopModal();
      }
    });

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

  private openEndOfNightModal(fromEndless = false): void {
    if (this.photoMode) this.setPhotoMode(false);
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

    const modal = document.getElementById('shift-summary-modal');
    const summaryEl = document.getElementById('shift-summary-text');
    const statsGrid = document.getElementById('shift-stats-grid');
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (!modal || !summaryEl) return;

    if (fromEndless) {
      summaryEl.textContent =
        `Chốt lượt Thâu Đêm Vô Tận: ${this.endlessServedInRun} lượt khách, thu ${this.endlessCoinsInRun} Xu ` +
        `(Kỷ lục: ${this.save.endlessBestServed} khách · ${this.save.endlessBestCoins} Xu).`;
    } else {
      const recordNote = isNewRecord ? ' Kỷ lục ca đêm mới!' : '';
      summaryEl.textContent = `Khép lại Đêm thứ ${this.save.nightNumber} lúc 02:00 sáng. Quán thu được ${this.coinsEarnedInShift} Xu giữa đêm mưa.${recordNote}`;
    }
    if (statsGrid) {
      renderShiftSummaryStats(statsGrid, {
        servedPassInShift: fromEndless ? this.endlessServedInRun : this.servedPassInShift,
        ordersPerShift: ORDERS_PER_NIGHT_SHIFT,
        perfectInShift: this.perfectInShift,
        tipsInShift: this.tipsInShift,
        bestStreak: this.save.bestStreak,
        comboBonusInShift: this.comboBonusInShift,
        bestShiftCoins: fromEndless ? this.save.endlessBestCoins : this.save.bestShiftCoins,
        isEndless: fromEndless
      });
    }
    if (btnReward) {
      const bonusCap = fromEndless ? Math.min(this.coinsEarnedInShift, 300) : this.coinsEarnedInShift;
      btnReward.disabled = bonusCap <= 0;
      btnReward.textContent = fromEndless
        ? `Thưởng Ca Vô Tận (+${bonusCap} Xu)`
        : `Thưởng Nhân Đôi Ca Đêm (+${bonusCap} Xu)`;
    }
    modal.classList.remove('hidden');
  }

  private handleShareShiftCard(): void {
    const servedLine = this.lastSummaryWasEndless
      ? `Phục vụ: ${this.endlessServedInRun} khách (Vô tận) · Chuỗi max: x${this.save.bestStreak}`
      : `Phục vụ: ${this.servedPassInShift}/${ORDERS_PER_NIGHT_SHIFT} khách · Chuỗi max: x${this.save.bestStreak}`;
    const baseText =
      `Tiệm Ăn Đêm Hẻm Nhỏ 3D — Đêm ${this.save.nightNumber} (Cấp ${this.save.level})\n` +
      `Doanh thu ca: ${this.coinsEarnedInShift} Xu (Kỷ lục: ${this.save.bestShiftCoins} Xu)\n` +
      servedLine;
    const text = this.platform.shouldAllowExternalLinks()
      ? `${baseText}\nChơi ngay: https://thanhlampro1012.github.io/Tiem_An_Dem_Hem_Nho/`
      : baseText;

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      void navigator.clipboard.writeText(text).then(
        () => this.showToast('Đã sao chép phiếu thành tích Ca Đêm vào bộ nhớ tạm.'),
        () => this.showToast(`Thành tích Đêm ${this.save.nightNumber}: ${this.coinsEarnedInShift} Xu.`)
      );
    } else {
      this.showToast(`Thành tích Đêm ${this.save.nightNumber}: ${this.coinsEarnedInShift} Xu.`);
    }
  }

  private async handleClaimDoubleShiftReward(): Promise<void> {
    if (this.rewardClaimedThisShift || this.rewardRequestPending || this.coinsEarnedInShift <= 0) {
      return;
    }
    this.rewardRequestPending = true;
    const rewardSnapshot = this.lastSummaryWasEndless
      ? Math.min(this.coinsEarnedInShift, 300)
      : this.coinsEarnedInShift;
    const btnReward = document.getElementById('btn-double-reward') as HTMLButtonElement | null;
    if (btnReward) {
      btnReward.disabled = true;
      btnReward.textContent = 'Đang mở thưởng ca đêm...';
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
        if (!this.lastSummaryWasEndless && rewardSnapshot * 2 > this.save.bestShiftCoins) {
          this.save.bestShiftCoins = rewardSnapshot * 2;
        }
        this.save = this.saveManager.save(this.save);
        this.audio.playCoinChime(true);
        this.updateTopHud();
        if (btnReward) {
          btnReward.disabled = true;
          btnReward.textContent = this.lastSummaryWasEndless
            ? 'Đã nhận thưởng Ca Vô Tận'
            : 'Đã nhận thưởng x2 Ca Đêm';
        }
      } else if (btnReward) {
        btnReward.disabled = false;
        btnReward.textContent = this.lastSummaryWasEndless
          ? `Thử lại thưởng (+${rewardSnapshot} Xu)`
          : `Thử lại thưởng x2 (+${rewardSnapshot} Xu)`;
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
    this.alleyFeastActiveThisNight = false;
    this.lastSummaryWasEndless = false;
    this.endlessServedInRun = 0;
    this.endlessCoinsInRun = 0;
    this.save = this.saveManager.save(this.save);
    this.bistro3d?.resetForNewShift();
    this.checkAndClaimAchievements(true);
    this.refreshNightQuests();
    this.renderQuickStationButtons();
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
      const streakSuffix = this.save.currentStreak >= 2 ? ` · x${this.save.currentStreak}` : '';
      coinsEl.textContent = `${this.save.coins} Xu${streakSuffix}`;
    }
    if (levelEl) {
      const nextXp = getNextLevelXp(this.save.level);
      levelEl.textContent = `Cấp ${this.save.level} (${this.save.xp}/${nextXp} XP)`;
    }
    if (clockEl) {
      const prog = this.ordersCompletedInShift / ORDERS_PER_NIGHT_SHIFT;
      const totalMinutes = Math.round(17 * 60 + 30 + prog * 510);
      const hh = Math.floor(totalMinutes / 60) % 24;
      const mm = totalMinutes % 60;
      const rushTag = this.isRainstormRush() ? ' · Mưa rào +15%' : '';
      const zenTag = this.save.zenMode ? ' · Zen' : '';
      clockEl.textContent = `Đêm ${this.save.nightNumber} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(
        2,
        '0'
      )}${rushTag}${zenTag}`;
    }
    if (btnAudio) {
      btnAudio.textContent = this.save.audioEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt';
    }
    if (btnAmbience) {
      btnAmbience.textContent = this.save.ambienceEnabled ? 'Mưa: Bật' : 'Mưa: Tắt';
    }
    if (btnSandbox) {
      btnSandbox.style.display = isSandboxToggleAvailable(this.save.level) ? 'inline-flex' : 'none';
      btnSandbox.textContent = this.save.sandboxUnlockAll ? 'Đang mở 4 Trạm' : 'Thử 4 Trạm';
    }
    const eventBadge = document.getElementById('hud-night-event-badge');
    if (eventBadge) {
      const ev = getNightEventForNight(this.save.nightNumber);
      const specStation = this.getCurrentSpecialStation();
      const evTitle = this.save.language === 'en' ? ev.titleEn : ev.titleVi;
      const endlessSuffix = this.endlessMode
        ? ` · Endless ${this.endlessServedInRun}`
        : '';
      eventBadge.textContent = `${evTitle} · ${t(this.save.language, 'special_prefix')}: ${STATION_LABELS[specStation]}${endlessSuffix}`;
    }
  }

  private openRecipeDialogSafely(): void {
    const game = this.bistro3d;
    if (!game) return;
    const choices = game.recipeChoices();
    if (!choices.length) return;
    // Vá lỗi kẹt con trỏ FPS: luôn nhả khóa chuột trước khi mở bảng chọn nguyên liệu
    this.releasePointerLock();
    openRecipePicker(choices, (dish) => game.startRecipe(dish), undefined, this.save.manualRecipeMode);
  }

  private handleKitchenBonus(coins: number, xp: number, reason: string): void {
    const prevLevel = this.save.level;
    this.save.coins += coins;
    this.save.xp += xp;
    this.save.level = computeLevelFromXp(this.save.xp);
    this.coinsEarnedInShift += coins;
    this.save = this.saveManager.save(this.save);
    if (this.save.level > prevLevel) {
      this.bistro3d?.syncUpgradesAndUnlocks();
      this.renderQuickStationButtons();
      this.showToast(`Lên Cấp ${this.save.level} — mở khóa thêm Trạm bếp và Decor 3D mới.`);
    } else {
      this.showToast(reason);
    }
    this.updateTopHud();
  }

  private renderOrderTicketsRail(tickets: readonly OrderTicketSummary[]): void {
    const rail = document.getElementById('order-tickets-rail');
    if (!rail) return;
    rail.innerHTML = '';
    for (const tk of tickets) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `order-ticket-card${tk.isVip ? ' vip' : ''}${tk.urgent ? ' urgent' : ''}`;
      card.title = 'Nhấn để tự đi nấu hoặc giao món cho bàn này';
      card.addEventListener('click', () => this.bistro3d?.handleOrderTicketClick(tk.tableIndex));

      const head = document.createElement('div');
      head.className = 'ot-head';
      const title = document.createElement('span');
      title.textContent = `${tk.tableLabel} · ${tk.customerName}${tk.isVip ? ' [VIP]' : ''}`;
      const pctEl = document.createElement('span');
      pctEl.textContent = tk.zenMode ? 'Zen' : `${tk.patiencePct}%`;
      head.appendChild(title);
      head.appendChild(pctEl);
      card.appendChild(head);

      const itemsWrap = document.createElement('div');
      itemsWrap.className = 'ot-items';
      for (const it of tk.items) {
        const row = document.createElement('div');
        row.className = `ot-item${it.done ? ' done' : ''}`;
        const name = document.createElement('span');
        name.textContent = it.shortName;
        const note = document.createElement('span');
        note.className = 'ot-note';
        note.textContent = it.note;
        row.appendChild(name);
        row.appendChild(note);
        itemsWrap.appendChild(row);
      }
      card.appendChild(itemsWrap);

      const track = document.createElement('div');
      track.className = 'ot-track';
      const fill = document.createElement('div');
      fill.className = 'ot-fill';
      fill.style.width = `${tk.zenMode ? 100 : tk.patiencePct}%`;
      fill.style.background = tk.zenMode ? '#38bdf8' : tk.patiencePct > 50 ? '#4ade80' : tk.patiencePct > 25 ? '#f59e0b' : '#ef4444';
      track.appendChild(fill);
      card.appendChild(track);
      rail.appendChild(card);
    }
  }

  private renderQuickRecipeStrip(stationId: StationId | null, choices: readonly QuickStationChoice[]): void {
    const strip = document.getElementById('quick-recipe-strip');
    if (!strip) return;
    if (!stationId || choices.length === 0) {
      strip.classList.add('hidden');
      strip.innerHTML = '';
      return;
    }
    strip.innerHTML = '';
    for (const ch of choices) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quick-recipe-chip';
      btn.textContent = `${ch.index + 1}. ${ch.label} · ${ch.note}`;
      btn.addEventListener('click', () => {
        this.bistro3d?.startQuickChoice(stationId, ch.recipe);
      });
      strip.appendChild(btn);
    }
    strip.classList.remove('hidden');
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
        rp.textContent = `[E / Click] ${prompt.label}`;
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
      titleEl.textContent = `${prep.stationName} · ${prep.dishLabel}`;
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
      goldEl.style.display = isHeat ? 'block' : 'none';
      if (isHeat) {
        goldEl.style.left = prep.stationId === 'grill' ? '68%' : '70%';
        goldEl.style.width = '20%';
      }
      fillEl.style.width = `${prep.progressPct}%`;
      fillEl.style.background =
        prep.status === 'golden' ? '#4ade80' : prep.status === 'burnt' ? '#f87171' : '#dfa654';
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
    qt.textContent = `“${quote}”`;
    el.appendChild(sp);
    el.appendChild(qt);
    el.classList.add('visible');
    this.whisperTimeoutId = window.setTimeout(() => {
      el.classList.remove('visible');
      this.whisperTimeoutId = null;
    }, durationMs);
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

  public dispose(): void {
    if (this.toastTimeoutId !== null) {
      window.clearTimeout(this.toastTimeoutId);
      this.toastTimeoutId = null;
    }
    if (this.whisperTimeoutId !== null) {
      window.clearTimeout(this.whisperTimeoutId);
      this.whisperTimeoutId = null;
    }
    if (this.welcomePillTimeoutId !== null) {
      window.clearTimeout(this.welcomePillTimeoutId);
      this.welcomePillTimeoutId = null;
    }
    this.cleanupFocusLifecycle?.();
    this.cleanupFocusLifecycle = null;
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

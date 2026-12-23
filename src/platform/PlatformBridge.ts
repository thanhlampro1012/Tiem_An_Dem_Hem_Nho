declare global {
  interface Window {
    PokiSDK?: {
      init: () => Promise<void>;
      gameLoadingFinished: () => void;
      gameplayStart: () => void;
      gameplayStop: () => void;
      happyTime?: (intensity: number) => void;
      rewardedBreak: () => Promise<boolean>;
    };
    CrazyGames?: {
      SDK?: {
        init?: () => Promise<void>;
        game?: {
          loadingStart?: () => void;
          loadingStop?: () => void;
          gameplayStart: () => void;
          gameplayStop: () => void;
          happytime: () => void;
        };
        ad?: {
          requestAd: (
            type: 'rewarded' | 'midgame',
            callbacks: {
              adStarted?: () => void;
              adFinished?: () => void;
              adError?: () => void;
            }
          ) => void;
        };
      };
    };
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: {
        App?: {
          addListener?: (
            eventName: 'backButton',
            listenerFunc: () => void
          ) => Promise<{ remove: () => Promise<void> }>;
        };
        Haptics?: {
          impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
          notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
        };
        StatusBar?: {
          setStyle?: (opts: { style: 'DARK' | 'LIGHT' }) => Promise<void>;
          setBackgroundColor?: (opts: { color: string }) => Promise<void>;
        };
      };
    };
  }
}

export type HapticStyle = 'light' | 'medium' | 'success';
export type PlatformEnv = 'poki' | 'crazygames' | 'capacitor' | 'web';

export class PlatformBridge {
  private isGameplayActive = false;

  public getEnvironment(): PlatformEnv {
    if (typeof window === 'undefined') return 'web';
    if (window.PokiSDK) return 'poki';
    if (window.CrazyGames?.SDK) return 'crazygames';
    if (window.Capacitor?.isNativePlatform?.()) return 'capacitor';
    return 'web';
  }

  public isPortalEnvironment(): boolean {
    const env = this.getEnvironment();
    return env === 'poki' || env === 'crazygames';
  }

  public shouldAllowExternalLinks(): boolean {
    return !this.isPortalEnvironment();
  }

  public bindFocusLifecycle(onBlur: () => void, onFocus: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const handleBlur = (): void => onBlur();
    const handleFocus = (): void => onFocus();
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }

  public bindHardwareBackButton(onBack: () => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const capApp = window.Capacitor?.Plugins?.App;
    if (!capApp?.addListener) return () => {};
    let handle: { remove: () => Promise<void> } | null = null;
    let disposed = false;
    void capApp
      .addListener('backButton', () => onBack())
      .then((h) => {
        if (disposed) void h.remove();
        else handle = h;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (handle) void handle.remove();
    };
  }

  public async init(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (window.PokiSDK) {
      try {
        await window.PokiSDK.init();
        window.PokiSDK.gameLoadingFinished();
      } catch {
        // Tiếp tục chạy chế độ độc lập nếu PokiSDK đang ở môi trường dev
      }
    }
    if (window.CrazyGames?.SDK) {
      try {
        window.CrazyGames.SDK.game?.loadingStart?.();
        await window.CrazyGames.SDK.init?.();
        window.CrazyGames.SDK.game?.loadingStop?.();
      } catch {
        // Bỏ qua nếu đang chạy cục bộ không có khung CrazyGames
      }
    }
    const statusBar = window.Capacitor?.Plugins?.StatusBar;
    if (statusBar) {
      try {
        await statusBar.setStyle?.({ style: 'DARK' });
        await statusBar.setBackgroundColor?.({ color: '#120d0a' });
      } catch {
        // Bỏ qua nếu thiết bị không hỗ trợ tùy biến StatusBar
      }
    }
  }

  public gameplayStart(): void {
    if (this.isGameplayActive || typeof window === 'undefined') return;
    this.isGameplayActive = true;
    try {
      window.PokiSDK?.gameplayStart();
      window.CrazyGames?.SDK?.game?.gameplayStart();
    } catch {
      // ignore
    }
  }

  public gameplayStop(): void {
    if (!this.isGameplayActive || typeof window === 'undefined') return;
    this.isGameplayActive = false;
    try {
      window.PokiSDK?.gameplayStop();
      window.CrazyGames?.SDK?.game?.gameplayStop();
    } catch {
      // ignore
    }
  }

  public happyTime(intensity = 0.6): void {
    if (typeof window === 'undefined') return;
    try {
      const clamped = Math.min(1, Math.max(0.1, intensity));
      window.PokiSDK?.happyTime?.(clamped);
      window.CrazyGames?.SDK?.game?.happytime();
    } catch {
      // ignore
    }
  }

  public triggerHaptic(style: HapticStyle): void {
    if (typeof window !== 'undefined') {
      const capHaptics = window.Capacitor?.Plugins?.Haptics;
      if (capHaptics) {
        try {
          if (style === 'success') {
            void capHaptics.notification?.({ type: 'SUCCESS' });
          } else {
            void capHaptics.impact?.({ style: style === 'light' ? 'LIGHT' : 'MEDIUM' });
          }
          return;
        } catch {
          // Rơi về navigator.vibrate nếu Capacitor Haptics lỗi
        }
      }
    }
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') {
      return;
    }
    try {
      if (style === 'light') navigator.vibrate(10);
      else if (style === 'medium') navigator.vibrate(22);
      else navigator.vibrate([16, 30, 24]);
    } catch {
      // Safari / Desktop không hỗ trợ vibrate sẽ tự bỏ qua êm ái
    }
  }

  /** Chỉ các cổng game có quảng cáo thưởng; trang web riêng thì không. */
  public hasRewardedAds(): boolean {
    return typeof window !== 'undefined' && Boolean(window.PokiSDK || window.CrazyGames?.SDK?.ad);
  }

  public async requestRewardedBreak(
    onPauseAudio: () => void,
    onResumeAudio: () => void,
    resumeGameplayAfter = false
  ): Promise<boolean> {
    if (typeof window === 'undefined') return true;

    this.gameplayStop();
    onPauseAudio();

    try {
      if (window.PokiSDK) {
        const rewarded = await window.PokiSDK.rewardedBreak();
        return Boolean(rewarded);
      }
      if (window.CrazyGames?.SDK?.ad) {
        return await new Promise<boolean>((resolve) => {
          let settled = false;
          const finish = (ok: boolean): void => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve(ok);
          };
          const timer = window.setTimeout(() => finish(false), 20000);
          try {
            window.CrazyGames?.SDK?.ad?.requestAd('rewarded', {
              adFinished: () => finish(true),
              adError: () => finish(false)
            });
          } catch {
            finish(false);
          }
        });
      }
      // Ở bản Web độc lập / Demo MVP: cho phép nhận thưởng thử nghiệm sau 0.35s
      await new Promise((r) => setTimeout(r, 350));
      return true;
    } catch {
      return false;
    } finally {
      onResumeAudio();
      if (resumeGameplayAfter) {
        this.gameplayStart();
      }
    }
  }

  public async requestRewardedDoubleCoins(
    onPauseAudio: () => void,
    onResumeAudio: () => void,
    resumeGameplayAfter = false
  ): Promise<boolean> {
    return this.requestRewardedBreak(onPauseAudio, onResumeAudio, resumeGameplayAfter);
  }
}

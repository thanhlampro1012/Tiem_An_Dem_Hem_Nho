import { AssetLoader } from '../data/AssetManifest.ts';
import type { AssetLoadStatus } from '../data/AssetManifest.ts';
import { CUSTOMERS_STORY_CONFIG } from '../data/CustomersStoryConfig.ts';
import { USE_CUSTOM_WEBP_SPRITES } from '../data/DecorUpgradesConfig.ts';
import {
  DRINK_LIQUIDS,
  FRYER_COATS,
  GRILL_GLAZES,
  NOODLE_BROTHS
} from '../data/RecipesConfig.ts';
import { clampDeltaTime } from '../state/GameCore.ts';
import type { StationWorkspace } from '../stations/StationControllers.ts';
import type { CustomerMood, CustomerOrder, StationId } from '../types/game.ts';

interface PooledParticle {
  active: boolean;
  kind: 'rain' | 'splash' | 'steam' | 'ember' | 'bubble' | 'note' | 'sparkle' | 'heart' | 'dust';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DepartingCustomerState {
  customerId: string;
  progress01: number;
  wasPositive: boolean;
  wasRadiant: boolean;
  bubbleText: string;
}

interface FloatingPopup {
  active: boolean;
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 220;
const RAIN_POOL_LIMIT = 130; // Dành riêng 0..129 cho mưa & nước bắn, 130..219 cho khói/than/bọt/tim không bao giờ bị ghi đè!
const MAX_FLOATERS = 16;

export interface StageRenderState {
  activeStation: StationId;
  shiftProgress01: number;
  currentOrder: CustomerOrder | null;
  ownedUpgrades: readonly string[];
  workspace: StationWorkspace;
  customerReactionTimer: number;
  customerReactionPositive: boolean;
  audioEnabled: boolean;
  goldenZoneBonus: number;
  isRainstormRush: boolean;
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * Math.min(1, Math.max(0, t)));
}

function lerpRgb(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): string {
  const r = lerpChannel(c1[0], c2[0], t);
  const g = lerpChannel(c1[1], c2[1], t);
  const b = lerpChannel(c1[2], c2[2], t);
  return `rgb(${r}, ${g}, ${b})`;
}

export class DioramaStage {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private viewW = 640;
  private viewH = 320;
  private currentDpr = 1;
  private timeSec = 0;
  private particles: PooledParticle[] = [];
  private rainParticleCursor = 0;
  private fxParticleCursor = RAIN_POOL_LIMIT;
  private floaters: FloatingPopup[] = [];
  private floaterCursor = 0;
  private rainEmitAccum = 0;
  private cookEmitAccum = 0;
  private lightningFlashAlpha = 0;
  private nextLightningSec = 9;
  private reducedMotion = false;
  private useWebpSprites = USE_CUSTOM_WEBP_SPRITES;
  private ownedSetCache: Set<string> = new Set();
  private ownedCacheKey = '';
  private assetLoader = new AssetLoader();
  private onAssetProgressCb: ((status: AssetLoadStatus) => void) | null = null;
  private customerEntranceAnim = 0;
  private customerStaySec = 0;
  private lastOrderId = '';
  private curtainSwayBoost = 0;
  private passerby1X = -120;
  private passerby2X = 960;
  private blinkCountdownSec = 3.2;
  private blinkCloseSec = 0;
  private departingCustomer: DepartingCustomerState | null = null;
  private resizeFrameCounter = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onAssetProgress?: (status: AssetLoadStatus) => void,
    initialUseWebp = USE_CUSTOM_WEBP_SPRITES
  ) {
    this.canvas = canvas;
    this.useWebpSprites = initialUseWebp;
    this.onAssetProgressCb = onAssetProgress ?? null;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Trình duyệt không hỗ trợ Canvas 2D.');
    }
    this.ctx = context;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        kind: 'rain',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 2,
        alpha: 0.5,
        life: 0,
        maxLife: 1,
        color: '#ffffff'
      });
    }

    for (let i = 0; i < MAX_FLOATERS; i++) {
      this.floaters.push({
        active: false,
        text: '',
        x: 0,
        y: 0,
        vy: -36,
        life: 0,
        maxLife: 1.3,
        color: '#fde047'
      });
    }

    this.assetLoader.preloadAll(this.useWebpSprites, onAssetProgress);
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      try {
        this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch {
        this.reducedMotion = false;
      }
    }
  }

  public setUseWebpSprites(enabled: boolean): void {
    this.useWebpSprites = enabled;
    if (enabled) {
      this.assetLoader.preloadAll(true, this.onAssetProgressCb ?? undefined);
    }
  }

  private getOwnedSet(ownedUpgrades: readonly string[]): Set<string> {
    const key = ownedUpgrades.join('|');
    if (key !== this.ownedCacheKey) {
      this.ownedCacheKey = key;
      this.ownedSetCache.clear();
      for (const id of ownedUpgrades) {
        this.ownedSetCache.add(id);
      }
    }
    return this.ownedSetCache;
  }

  public spawnFloatingText(text: string, normX = 0.5, normY = 0.56, color = '#fde047'): void {
    const w = this.viewW;
    const h = this.viewH;
    const fl = this.floaters[this.floaterCursor]!;
    this.floaterCursor = (this.floaterCursor + 1) % MAX_FLOATERS;
    fl.active = true;
    fl.text = text;
    fl.x = w * normX;
    fl.y = h * normY;
    fl.vy = -38;
    fl.life = 0;
    fl.maxLife = 1.45;
    fl.color = color;
  }

  public markResizeDirty(): void {
    this.resizeFrameCounter = 0;
  }

  public getPoolCapacity(): number {
    return this.particles.length;
  }

  public triggerCustomerDeparture(
    customerId: string,
    wasPositive: boolean,
    accuracyScore: number,
    bubbleText = ''
  ): void {
    const wasRadiant = wasPositive && accuracyScore >= 85;
    this.departingCustomer = {
      customerId,
      progress01: 0,
      wasPositive,
      wasRadiant,
      bubbleText
    };
    this.curtainSwayBoost = Math.max(this.curtainSwayBoost, 0.75);

    if (wasRadiant) {
      const w = this.viewW;
      const h = this.viewH;
      for (let i = 0; i < 6; i++) {
        this.spawnParticle(
          i % 2 === 0 ? 'heart' : 'sparkle',
          w * 0.5 + (Math.random() - 0.5) * 90,
          h * 0.34 + (Math.random() - 0.5) * 26,
          (Math.random() - 0.5) * 28,
          -34 - Math.random() * 24,
          11 + Math.random() * 5,
          1.25,
          i % 2 === 0 ? '#fb7185' : '#fde047'
        );
      }
    }
  }

  public emitBurstParticles(
    kind: PooledParticle['kind'],
    count: number,
    normX: number,
    normY: number,
    color: string
  ): void {
    const w = this.viewW;
    const h = this.viewH;
    const ox = w * normX;
    const oy = h * normY;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + Math.random() * 0.4;
      const spd = 24 + Math.random() * 44;
      this.spawnParticle(
        kind,
        ox + (Math.random() - 0.5) * 18,
        oy + (Math.random() - 0.5) * 14,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 22,
        kind === 'sparkle' ? 6 + Math.random() * 4 : 3.5 + Math.random() * 3,
        0.7 + Math.random() * 0.35,
        color
      );
    }
  }

  /**
   * Kết xuất sprite .webp kèm bóng đổ tiếp xúc mềm (Contact Drop Shadow) và ánh hắt ấm 2700K
   * để ảnh .webp bán tả thực hòa quyện tự nhiên 100% với ánh đèn mặt quầy gỗ.
   */
  private tryDrawCustomSprite(
    ctx: CanvasRenderingContext2D,
    assetKey: string,
    cx: number,
    cy: number,
    drawW: number,
    drawH: number,
    withShadow = true,
    withWarmTint = true
  ): boolean {
    if (!this.useWebpSprites) return false;
    const img = this.assetLoader.getImage(assetKey);
    if (!img) return false;
    if (withShadow) {
      ctx.fillStyle = 'rgba(15, 8, 4, 0.42)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + drawH * 0.42, drawW * 0.44, drawH * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.drawImage(img, cx - drawW * 0.5, cy - drawH * 0.5, drawW, drawH);
    if (withWarmTint) {
      const tintGrad = ctx.createRadialGradient(
        cx,
        cy - drawH * 0.15,
        drawW * 0.08,
        cx,
        cy,
        Math.max(drawW, drawH) * 0.58
      );
      tintGrad.addColorStop(0, 'rgba(253, 224, 71, 0.11)');
      tintGrad.addColorStop(1, 'rgba(234, 88, 12, 0.04)');
      ctx.fillStyle = tintGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, drawW * 0.48, drawH * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }

  private spawnParticle(
    kind: PooledParticle['kind'],
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string
  ): void {
    let idx: number;
    if (kind === 'rain' || kind === 'splash') {
      idx = this.rainParticleCursor;
      this.rainParticleCursor = (this.rainParticleCursor + 1) % RAIN_POOL_LIMIT;
    } else {
      idx = this.fxParticleCursor;
      this.fxParticleCursor += 1;
      if (this.fxParticleCursor >= MAX_PARTICLES) {
        this.fxParticleCursor = RAIN_POOL_LIMIT;
      }
    }
    const p = this.particles[idx]!;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = 0;
    p.maxLife = maxLife;
    p.alpha = 1;
    p.color = color;
  }

  public resizeToContainer(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const logicalW = Math.max(320, Math.floor(rect.width || 640));
    const logicalH = Math.max(180, Math.floor(rect.height || 300));
    const targetW = Math.floor(logicalW * dpr);
    const targetH = Math.floor(logicalH * dpr);
    this.viewW = logicalW;
    this.viewH = logicalH;
    this.currentDpr = dpr;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  public updateAndRender(rawDtSec: number, state: StageRenderState): void {
    const dt = clampDeltaTime(rawDtSec);
    this.timeSec += dt;

    if (state.currentOrder && state.currentOrder.orderId !== this.lastOrderId) {
      this.lastOrderId = state.currentOrder.orderId;
      this.customerEntranceAnim = 0;
      this.customerStaySec = 0;
      this.curtainSwayBoost = 1.0;
    }
    this.customerEntranceAnim = Math.min(1, this.customerEntranceAnim + dt * 2.2);
    this.customerStaySec += dt;
    this.curtainSwayBoost = Math.max(0, this.curtainSwayBoost - dt * 1.05);

    if (this.departingCustomer) {
      this.departingCustomer.progress01 += dt * 1.08;
      if (this.departingCustomer.progress01 >= 1) {
        this.departingCustomer = null;
      }
    }

    // Nhịp chớp mắt tự nhiên ngẫu nhiên 2.8–4.5s, nhắm mắt 0.14s
    if (this.blinkCloseSec > 0) {
      this.blinkCloseSec = Math.max(0, this.blinkCloseSec - dt);
    } else {
      this.blinkCountdownSec -= dt;
      if (this.blinkCountdownSec <= 0) {
        this.blinkCloseSec = 0.14;
        this.blinkCountdownSec = 2.8 + Math.random() * 1.7;
      }
    }

    this.passerby1X += dt * 34;
    if (this.passerby1X > 980) {
      this.passerby1X = -160;
    }
    this.passerby2X -= dt * 24;
    if (this.passerby2X < -180) {
      this.passerby2X = 1040;
    }

    if (this.resizeFrameCounter === 0) {
      this.resizeToContainer();
    }
    this.resizeFrameCounter = (this.resizeFrameCounter + 1) % 8;

    const w = this.viewW;
    const h = this.viewH;
    const ctx = this.ctx;
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(this.currentDpr, 0, 0, this.currentDpr, 0, 0);
    }

    // Cơn mưa rào dịu nhẹ theo bước thời gian dt (đồng đều 60Hz và 120Hz, tôn trọng prefers-reduced-motion)
    const rainRatePerSec = this.reducedMotion ? 32 : state.isRainstormRush ? 210 : 120;
    this.rainEmitAccum += dt * rainRatePerSec;
    const toSpawnRain = Math.min(8, Math.floor(this.rainEmitAccum));
    this.rainEmitAccum -= toSpawnRain;
    for (let i = 0; i < toSpawnRain; i++) {
      this.spawnParticle(
        'rain',
        Math.random() * (w * 1.18),
        -10,
        state.isRainstormRush ? -96 : -68,
        (state.isRainstormRush ? 460 : 380) + Math.random() * 130,
        state.isRainstormRush ? 1.55 : 1.35,
        0.92,
        state.isRainstormRush ? 'rgba(186, 230, 253, 0.52)' : 'rgba(186, 230, 253, 0.42)'
      );
    }

    if (state.isRainstormRush && !this.reducedMotion) {
      this.nextLightningSec -= dt;
      if (this.nextLightningSec <= 0) {
        this.lightningFlashAlpha = 0.22;
        this.nextLightningSec = 7.5 + Math.random() * 6.5;
      }
    }
    if (this.lightningFlashAlpha > 0) {
      this.lightningFlashAlpha = Math.max(0, this.lightningFlashAlpha - dt * 1.1);
    }

    this.cookEmitAccum += dt;
    if (this.cookEmitAccum >= 0.032) {
      this.cookEmitAccum = 0;
      if (Math.random() < (state.isRainstormRush ? 0.65 : 0.35)) {
        this.spawnParticle(
          'splash',
          w * (0.08 + Math.random() * 0.84),
          h * 0.57 + (Math.random() - 0.5) * 6,
          (Math.random() - 0.5) * 26,
          -18 - Math.random() * 18,
          2.1,
          0.26,
          'rgba(186, 230, 253, 0.5)'
        );
      }
      this.emitCookingParticles(w, h, state);
    }
    this.stepParticles(dt);
    this.stepFloaters(dt);

    ctx.clearRect(0, 0, w, h);
    this.renderLayer1Alley(ctx, w, h, state.shiftProgress01);
    this.renderParticlesByKind(ctx, 'rain');
    this.renderParticlesByKind(ctx, 'splash');
    this.renderLayer2MidgroundAndCustomer(ctx, w, h, state);
    this.renderLayer3CounterAndActiveStation(ctx, w, h, state);
    this.renderParticlesByKind(ctx, 'ember');
    this.renderParticlesByKind(ctx, 'bubble');
    this.renderParticlesByKind(ctx, 'dust');
    this.renderParticlesByKind(ctx, 'steam');
    this.renderParticlesByKind(ctx, 'sparkle');
    this.renderParticlesByKind(ctx, 'heart');
    this.renderParticlesByKind(ctx, 'note');
    this.renderFloaters(ctx);
  }

  private stepFloaters(dt: number): void {
    for (let i = 0; i < MAX_FLOATERS; i++) {
      const fl = this.floaters[i]!;
      if (!fl.active) continue;
      fl.life += dt;
      if (fl.life >= fl.maxLife) {
        fl.active = false;
        continue;
      }
      fl.y += fl.vy * dt;
    }
  }

  private renderFloaters(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 14px sans-serif';
    for (let i = 0; i < MAX_FLOATERS; i++) {
      const fl = this.floaters[i]!;
      if (!fl.active) continue;
      const alpha = Math.max(0, 1 - fl.life / fl.maxLife);
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = 'rgba(18, 13, 10, 0.88)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color;
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.restore();
  }

  private emitCookingParticles(w: number, h: number, state: StageRenderState): void {
    const cx = w * 0.5;
    const counterY = h * 0.77;
    const ws = state.workspace;

    if (state.activeStation === 'noodle' && ws.noodle.broth && Math.random() < 0.45) {
      this.spawnParticle(
        'steam',
        cx + (Math.random() - 0.5) * 64,
        counterY - 18,
        (Math.random() - 0.5) * 14,
        -32 - Math.random() * 18,
        12 + Math.random() * 12,
        1.7,
        'rgba(255, 247, 237, 0.24)'
      );
    }

    if (state.activeStation === 'grill' && ws.grill.base && ws.grill.isOnGrill && Math.random() < 0.55) {
      this.spawnParticle(
        'ember',
        cx + (Math.random() - 0.5) * 100,
        counterY + 8,
        (Math.random() - 0.5) * 28,
        -48 - Math.random() * 35,
        2.5 + Math.random() * 2,
        0.85,
        '#fb923c'
      );
      if (Math.random() < 0.35) {
        this.spawnParticle(
          'steam',
          cx + (Math.random() - 0.5) * 80,
          counterY - 10,
          (Math.random() - 0.5) * 18,
          -36,
          10 + Math.random() * 9,
          1.2,
          ws.grill.sideAHeat > 92 || ws.grill.sideBHeat > 92
            ? 'rgba(120, 113, 108, 0.35)'
            : 'rgba(254, 243, 199, 0.22)'
        );
      }
    }

    if (state.activeStation === 'fryer' && ws.fryer.base && ws.fryer.basketSubmerged && Math.random() < 0.75) {
      this.spawnParticle(
        'bubble',
        cx + (Math.random() - 0.5) * 90,
        counterY + (Math.random() - 0.5) * 26,
        (Math.random() - 0.5) * 15,
        -22 - Math.random() * 15,
        3 + Math.random() * 3.5,
        0.55,
        'rgba(254, 240, 138, 0.75)'
      );
    }

    const owned = this.getOwnedSet(state.ownedUpgrades);
    if (owned.has('lofi_radio') && state.audioEnabled && Math.random() < 0.045) {
      this.spawnParticle(
        'note',
        w * 0.13,
        h * 0.44,
        8 + Math.random() * 10,
        -20 - Math.random() * 8,
        10,
        1.9,
        'rgba(253, 224, 71, 0.78)'
      );
    }
  }

  private stepParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i]!;
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'splash' || p.kind === 'dust') {
        p.vy += 120 * dt;
      }
      const ratio = p.life / p.maxLife;
      p.alpha = 1 - ratio;
      if (p.kind === 'steam') {
        p.size += dt * 10;
      }
    }
  }

  private renderParticlesByKind(ctx: CanvasRenderingContext2D, kind: PooledParticle['kind']): void {
    ctx.save();
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i]!;
      if (!p.active || p.kind !== kind) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha));
      if (kind === 'rain') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 9, p.y + 24);
        ctx.stroke();
      } else if (kind === 'splash') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 2.2, p.size * 0.75, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (kind === 'note') {
        ctx.fillStyle = p.color;
        ctx.font = `${Math.round(p.size + 4)}px sans-serif`;
        ctx.fillText('♪', p.x, p.y);
      } else if (kind === 'heart') {
        ctx.fillStyle = p.color;
        ctx.font = `bold ${Math.round(p.size + 3)}px sans-serif`;
        ctx.fillText('♥', p.x, p.y);
      } else if (kind === 'sparkle') {
        ctx.fillStyle = p.color;
        ctx.font = `bold ${Math.round(p.size + 3)}px sans-serif`;
        ctx.fillText('✦', p.x, p.y);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderLayer1Alley(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    progress01: number
  ): void {
    const p = Math.min(1, Math.max(0, progress01));
    const drewCustomBg = this.tryDrawCustomSprite(
      ctx,
      'bg_rainy_alley',
      w * 0.5,
      h * 0.33,
      w,
      h * 0.66,
      false,
      false
    );

    if (drewCustomBg) {
      // Phủ lớp sắc thái thời gian ca đêm lên ảnh nền .webp (Hoàng hôn tím ấm -> Đêm sâu -> Sương sớm)
      let tintCol = 'rgba(11, 19, 43, 0.14)';
      if (p < 0.35) {
        tintCol = `rgba(107, 48, 75, ${(0.28 * (1 - p / 0.35)).toFixed(3)})`;
      } else if (p > 0.72) {
        tintCol = `rgba(56, 98, 130, ${(0.22 * ((p - 0.72) / 0.28)).toFixed(3)})`;
      }
      ctx.fillStyle = tintCol;
      ctx.fillRect(0, 0, w, h * 0.64);
    } else {
      // Chuyển màu mượt theo tiến độ ca đêm: Hoàng hôn -> Đêm sâu -> Sương sớm
      const sunsetTop: readonly [number, number, number] = [43, 29, 61];
      const sunsetBot: readonly [number, number, number] = [107, 48, 75];
      const nightTop: readonly [number, number, number] = [11, 19, 43];
      const nightBot: readonly [number, number, number] = [28, 37, 65];
      const dawnTop: readonly [number, number, number] = [17, 34, 51];
      const dawnBot: readonly [number, number, number] = [39, 64, 89];

      let topSky: string;
      let botSky: string;
      if (p < 0.35) {
        const t = p / 0.35;
        topSky = lerpRgb(sunsetTop, nightTop, t);
        botSky = lerpRgb(sunsetBot, nightBot, t);
      } else if (p < 0.72) {
        topSky = lerpRgb(nightTop, nightTop, 0);
        botSky = lerpRgb(nightBot, nightBot, 0);
      } else {
        const t = (p - 0.72) / 0.28;
        topSky = lerpRgb(nightTop, dawnTop, t);
        botSky = lerpRgb(nightBot, dawnBot, t);
      }

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.64);
      skyGrad.addColorStop(0, topSky);
      skyGrad.addColorStop(1, botSky);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h * 0.64);

      // Dãy nhà phố sâu trong hẻm đêm (độ tương phản dịu 40%)
      ctx.fillStyle = 'rgba(10, 15, 30, 0.74)';
      ctx.fillRect(w * 0.04, h * 0.11, w * 0.18, h * 0.48);
      ctx.fillRect(w * 0.22, h * 0.19, w * 0.1, h * 0.36);
      ctx.fillRect(w * 0.68, h * 0.18, w * 0.1, h * 0.37);
      ctx.fillRect(w * 0.78, h * 0.1, w * 0.19, h * 0.5);

      // Mặt đường đá ướt phản chiếu ánh đèn neon mờ ảo
      const roadY = h * 0.46;
      const roadGrad = ctx.createLinearGradient(0, roadY, 0, h * 0.62);
      roadGrad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
      roadGrad.addColorStop(1, 'rgba(8, 12, 24, 0.82)');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(w * 0.07, roadY, w * 0.86, h * 0.16);

      const bokehSpots: readonly [number, number, number, string, string][] = [
        [0.24, 0.25, 28, 'rgba(56, 189, 248, 0.18)', 'rgba(56, 189, 248, 0.12)'],
        [0.32, 0.31, 20, 'rgba(244, 114, 182, 0.19)', 'rgba(244, 114, 182, 0.11)'],
        [0.71, 0.25, 26, 'rgba(251, 191, 36, 0.18)', 'rgba(251, 191, 36, 0.12)'],
        [0.63, 0.33, 18, 'rgba(129, 140, 248, 0.2)', 'rgba(129, 140, 248, 0.11)']
      ];
      for (const [bx, by, br, col, refCol] of bokehSpots) {
        const pulse = 1 + Math.sin(this.timeSec * 1.45 + bx * 10) * 0.09;
        const gx = w * bx;
        const gy = h * by;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, br * pulse);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, br * pulse, 0, Math.PI * 2);
        ctx.fill();

        // Vệt phản chiếu dài mờ trên mặt đường ướt
        const shimmer = Math.sin(this.timeSec * 3.1 + bx * 18) * 3;
        ctx.fillStyle = refCol;
        ctx.beginPath();
        ctx.ellipse(gx + shimmer, roadY + h * 0.065, br * 0.45, h * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ánh chớp xa rất dịu trong cơn mưa rào giữa đêm (hoạt động cả trên nền .webp lẫn Canvas)
    if (this.lightningFlashAlpha > 0.01) {
      ctx.fillStyle = `rgba(224, 242, 254, ${this.lightningFlashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h * 0.64);
    }

    // 2 bóng khách bộ hành che ô đi ngang đầu hẻm xa
    this.drawAlleyPasserby(ctx, (this.passerby1X / 900) * w, h * 0.48, 1.0);
    this.drawAlleyPasserby(ctx, (this.passerby2X / 900) * w, h * 0.45, 0.78);

    // Lớp sương đêm là là mặt đất khi về gần rạng sáng (23:30 - 02:00)
    if (p > 0.65) {
      const mistAlpha = Math.min(0.28, (p - 0.65) * 0.75);
      const mistDrift = Math.sin(this.timeSec * 0.55) * 24;
      const mistGrad = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.6);
      mistGrad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      mistGrad.addColorStop(0.55, `rgba(186, 230, 253, ${mistAlpha.toFixed(3)})`);
      mistGrad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(mistDrift - 30, h * 0.42, w + 60, h * 0.18);
    }
  }

  private drawAlleyPasserby(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    scale: number
  ): void {
    const bob = Math.abs(Math.sin(this.timeSec * 5.2 + px * 0.02)) * 2.4 * scale;
    ctx.save();
    ctx.translate(px, py - bob);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.beginPath();
    ctx.arc(0, -24, 21, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -45);
    ctx.lineTo(0, -20);
    ctx.stroke();
    ctx.fillRect(-6, -22, 12, 33);
    ctx.restore();
  }

  private renderLayer2MidgroundAndCustomer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: StageRenderState
  ): void {
    const owned = this.getOwnedSet(state.ownedUpgrades);

    if (!this.tryDrawCustomSprite(ctx, 'mid_wooden_stall', w * 0.5, h * 0.34, w, h * 0.68, false, false)) {
      ctx.fillStyle = '#2d1a10';
      ctx.fillRect(0, 0, w * 0.07, h * 0.65);
      ctx.fillRect(w * 0.93, 0, w * 0.07, h * 0.65);
      ctx.fillRect(0, 0, w, h * 0.08);
    }

    const warmGlow = ctx.createRadialGradient(w * 0.5, h * 0.25, 20, w * 0.5, h * 0.45, w * 0.55);
    warmGlow.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    warmGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = warmGlow;
    ctx.fillRect(0, 0, w, h * 0.68);

    // 0. Nồi hầm đồng giữ nhiệt nhanh bên trái quầy (broth_kettle)
    if (owned.has('broth_kettle')) {
      const kx = w * 0.15;
      const ky = h * 0.56;
      ctx.fillStyle = '#9a3412';
      ctx.beginPath();
      ctx.ellipse(kx, ky, 18, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(kx, ky - 4, 17, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#452715';
    ctx.fillRect(w * 0.74, h * 0.44, w * 0.19, 10);
    // 1. Nâng cấp Bếp Than Hoa / Kệ gia vị (charcoal_regulator)
    if (owned.has('charcoal_regulator')) {
      if (!this.tryDrawCustomSprite(ctx, 'decor_spice_shelf', w * 0.8, h * 0.38, 56, 44)) {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(w * 0.76, h * 0.37, 13, 20);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(w * 0.795, h * 0.38, 13, 19);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(w * 0.835, h * 0.4, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(w * 0.835, h * 0.4, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Nâng cấp Quạt Đồng Cổ / Giỏ Chiên Tự Nảy (smart_fryer_timer)
    if (owned.has('smart_fryer_timer')) {
      if (!this.tryDrawCustomSprite(ctx, 'decor_brass_fan', w * 0.9, h * 0.52, 46, 46)) {
        const fx = w * 0.9;
        const fy = h * 0.51;
        ctx.save();
        ctx.translate(fx, fy);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(-10, 14, 20, 6);
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.rotate(this.timeSec * 5.2);
        ctx.fillStyle = 'rgba(251, 191, 36, 0.72)';
        for (let b = 0; b < 3; b++) {
          ctx.rotate((Math.PI * 2) / 3);
          ctx.beginPath();
          ctx.ellipse(6, 0, 6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    ctx.fillStyle = '#452715';
    ctx.fillRect(w * 0.07, h * 0.52, w * 0.21, 10);

    // 3. Đài Radio Đèn Điện Tử Lo-Fi
    if (owned.has('lofi_radio')) {
      if (!this.tryDrawCustomSprite(ctx, 'decor_lofi_radio', w * 0.12, h * 0.47, 46, 46)) {
        const rx = w * 0.09;
        const ry = h * 0.43;
        ctx.fillStyle = '#78350f';
        ctx.fillRect(rx, ry, 40, 26);
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx, ry, 40, 26);
        ctx.fillStyle = state.audioEnabled ? '#fde047' : '#78716c';
        ctx.fillRect(rx + 4, ry + 5, 17, 9);
        ctx.fillStyle = '#451a03';
        ctx.fillRect(rx + 24, ry + 5, 12, 16);
      }
    }

    // 4. Chú mèo tam thể thở êm & khẽ vẫy đuôi trên đệm gỗ
    if (owned.has('calico_cat')) {
      const breath = 1 + Math.sin(this.timeSec * 2.2) * 0.045;
      const tailWag = Math.sin(this.timeSec * 2.6) * 6;
      ctx.save();
      ctx.translate(w * 0.215, h * 0.51);
      // Đệm vải ấm
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      ctx.ellipse(0, 1, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Đuôi mèo phe phẩy
      ctx.strokeStyle = '#ea580c';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(15, -4);
      ctx.quadraticCurveTo(24, -10 + tailWag * 0.5, 22 + tailWag * 0.4, -17);
      ctx.stroke();

      ctx.scale(1, breath);
      if (!this.tryDrawCustomSprite(ctx, 'decor_calico_cat', 0, -6, 46, 36, false)) {
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.ellipse(0, -7, 18, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(-7, -10, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#292524';
        ctx.beginPath();
        ctx.arc(7, -8, 5, 0, Math.PI * 2);
        ctx.fill();
        // Tai mèo
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(-14, -14);
        ctx.lineTo(-10, -21);
        ctx.lineTo(-6, -14);
        ctx.fill();
      }
      ctx.restore();
    }

    // 5. Chậu Bonsai Tùng La Hán
    if (owned.has('bonsai_pine')) {
      if (!this.tryDrawCustomSprite(ctx, 'decor_bonsai_pine', w * 0.875, h * 0.36, 48, 48)) {
        const bx = w * 0.875;
        const by = h * 0.39;
        ctx.fillStyle = '#1e40af';
        ctx.fillRect(bx - 14, by, 28, 13);
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.quadraticCurveTo(bx - 6, by - 12, bx + 2, by - 22);
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        ctx.beginPath();
        ctx.arc(bx - 6, by - 17, 11, 0, Math.PI * 2);
        ctx.arc(bx + 7, by - 22, 12, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Mèo Thần Tài vẫy tay
    if (owned.has('lucky_cat_gold')) {
      if (!this.tryDrawCustomSprite(ctx, 'decor_lucky_cat', w * 0.78, h * 0.53, 44, 44)) {
        const lx = w * 0.78;
        const ly = h * 0.53;
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(lx, ly, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(lx - 10, ly + 4, 20, 4);
        const pawY = Math.sin(this.timeSec * 4.8) * 5;
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.ellipse(lx - 12, ly - 3 + pawY, 4.5, 8, -0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Khách vừa rời quán (bước ra màn mưa hẻm xa)
    if (this.departingCustomer) {
      this.renderDepartingCustomer(ctx, w, h, this.departingCustomer);
    }

    if (state.currentOrder) {
      this.renderExpressiveCustomer(ctx, w, h, state);
    }

    // Dây đèn vàng ấm treo cong dưới hiên gỗ
    ctx.save();
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.09);
    ctx.quadraticCurveTo(w * 0.5, h * 0.16, w * 0.92, h * 0.09);
    ctx.stroke();
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const bx = w * (0.08 + t * 0.84);
      const sag = Math.sin(t * Math.PI) * (h * 0.036);
      const by = h * 0.09 + sag;
      const bulbPulse = 0.75 + Math.sin(this.timeSec * 2.2 + i * 0.9) * 0.18;
      const bg = ctx.createRadialGradient(bx, by + 4, 1, bx, by + 4, 13);
      bg.addColorStop(0, `rgba(254, 240, 138, ${bulbPulse})`);
      bg.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(bx, by + 4, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(bx, by + 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const norenCount = 4;
    const norenTop = h * 0.07;
    const norenH = owned.has('noren_curtain') ? h * 0.14 : h * 0.1;
    const sway =
      Math.sin(this.timeSec * 1.4) * 3.2 + Math.sin(this.timeSec * 6.5) * 9 * this.curtainSwayBoost;

    let drewCustomNoren = false;
    if (owned.has('noren_curtain')) {
      ctx.save();
      ctx.translate(w * 0.5 + sway * 0.45, norenTop + norenH * 0.5);
      drewCustomNoren = this.tryDrawCustomSprite(
        ctx,
        'decor_noren_curtain',
        0,
        0,
        w * 0.84,
        norenH * 1.15,
        false,
        false
      );
      ctx.restore();
    }

    if (!drewCustomNoren) {
      for (let i = 0; i < norenCount; i++) {
        const flapW = (w * 0.82) / norenCount - 6;
        const fx = w * 0.09 + i * (flapW + 6);
        const phaseSway = sway + Math.sin(this.timeSec * 1.4 + i * 0.65) * 1.8;
        ctx.fillStyle = owned.has('noren_curtain') ? '#1e3a8a' : '#3f2718';
        ctx.beginPath();
        ctx.moveTo(fx, norenTop);
        ctx.lineTo(fx + flapW, norenTop);
        ctx.lineTo(fx + flapW + phaseSway, norenTop + norenH);
        ctx.lineTo(fx + phaseSway, norenTop + norenH);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = owned.has('noren_curtain')
          ? 'rgba(254, 243, 199, 0.5)'
          : 'rgba(254, 243, 199, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(fx + flapW * 0.5 + phaseSway * 0.6, norenTop + norenH * 0.65, 9, Math.PI, 0);
        ctx.stroke();
      }
    }

    const lanternPositions = owned.has('lantern_silk') ? [0.13, 0.87] : [0.13];
    for (let idx = 0; idx < lanternPositions.length; idx++) {
      const lxRatio = lanternPositions[idx]!;
      const angle = Math.sin(this.timeSec * 1.4 + idx * 1.7) * 0.095;
      ctx.save();
      ctx.translate(w * lxRatio, h * 0.08);
      ctx.rotate(angle);
      if (!this.tryDrawCustomSprite(ctx, 'decor_lantern_silk', 0, 36, 46, 52, false)) {
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, 18);
        ctx.stroke();

        const lg = ctx.createRadialGradient(0, 38, 3, 0, 38, 28);
        lg.addColorStop(0, '#fef08a');
        lg.addColorStop(0.55, '#ef4444');
        lg.addColorStop(1, '#991b1b');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(0, 38, 17, 22, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tua rua đèn lồng
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 60);
        ctx.lineTo(0, 68);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private renderDepartingCustomer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    dep: DepartingCustomerState
  ): void {
    const profile =
      CUSTOMERS_STORY_CONFIG.find((c) => c.id === dep.customerId) ?? CUSTOMERS_STORY_CONFIG[0]!;
    const t = dep.progress01;
    const heightFit = Math.min(1, Math.max(0.66, h / 275));
    const scale = (1.0 - t * 0.18) * heightFit;
    const nodY = dep.wasPositive ? Math.sin(t * Math.PI * 3) * 4 : 0;
    const cx = w * (0.5 + t * 0.24);
    const cy = h * 0.44 - t * 14 + nodY;

    ctx.save();
    ctx.globalAlpha = Math.max(0, (1 - t) * 0.92);
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    this.drawCustomerPortrait(
      ctx,
      profile,
      dep.wasRadiant ? 'happy' : dep.wasPositive ? 'waiting' : 'disappointed',
      0,
      false,
      dep.wasPositive
    );

    if (dep.bubbleText && t < 0.85) {
      ctx.font = 'bold 11px sans-serif';
      const label = dep.bubbleText.slice(0, 34);
      const bw = Math.min(200, Math.max(88, label.length * 6.2 + 16));
      ctx.fillStyle = 'rgba(20, 13, 9, 0.88)';
      ctx.strokeStyle = dep.wasPositive ? '#fde047' : '#f87171';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-bw * 0.5, -76, bw, 22);
      ctx.strokeRect(-bw * 0.5, -76, bw, 22);
      ctx.fillStyle = '#fffbeb';
      ctx.fillText(label, -bw * 0.5 + 8, -61);
    }
    ctx.restore();
  }

  private drawCustomerPortrait(
    ctx: CanvasRenderingContext2D,
    profile: (typeof CUSTOMERS_STORY_CONFIG)[number],
    mood: CustomerMood,
    pupilShiftX: number,
    isBlinking: boolean,
    holdingTakeoutBag: boolean
  ): void {
    const breathScaleX = 1 + Math.sin(this.timeSec * 2.15) * 0.015;
    const drewCustomCustomer = this.tryDrawCustomSprite(ctx, profile.assetKey, 0, 16, 140, 165, false, true);
    if (drewCustomCustomer) {
      // Phủ các lớp biểu cảm sống động (ửng hồng / mồ hôi & đồng hồ sốt ruột) ngay cả khi dùng ảnh .webp
      if (mood === 'happy' || mood === 'eager') {
        ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-16, -2, 6.5, 3.6, 0, 0, Math.PI * 2);
        ctx.ellipse(16, -2, 6.5, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (mood === 'impatient') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(22, -20 + Math.sin(this.timeSec * 6) * 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-34, 18, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-34, 18);
        ctx.lineTo(-34, 13);
        ctx.moveTo(-34, 18);
        ctx.lineTo(-30, 18);
        ctx.stroke();
      }
    } else {
      ctx.save();
      ctx.scale(breathScaleX, 1);
      const coatGrad = ctx.createLinearGradient(0, -20, 0, 95);
      coatGrad.addColorStop(0, profile.coatColor);
      coatGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = coatGrad;
      ctx.beginPath();
      ctx.ellipse(0, 66, 66, 56, 0, Math.PI, 0);
      ctx.fill();

      ctx.fillStyle = profile.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, 22, 26, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const skinGrad = ctx.createRadialGradient(0, -8, 6, 0, -10, 38);
      skinGrad.addColorStop(0, '#fde6cf');
      skinGrad.addColorStop(1, '#eab692');
      ctx.fillStyle = skinGrad;
      ctx.beginPath();
      ctx.ellipse(0, -12, 30, 34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Má ửng hồng ấm khi hài lòng/háo hức
      if (mood === 'happy' || mood === 'eager') {
        ctx.fillStyle = 'rgba(244, 114, 182, 0.34)';
        ctx.beginPath();
        ctx.ellipse(-16, -2, 6.5, 3.6, 0, 0, Math.PI * 2);
        ctx.ellipse(16, -2, 6.5, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = profile.hairColor;
      ctx.beginPath();
      ctx.arc(0, -22, 32, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();

      // Lông mày biểu cảm
      ctx.strokeStyle = profile.hairColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (mood === 'impatient') {
        ctx.moveTo(-17, -23);
        ctx.lineTo(-7, -19);
        ctx.moveTo(17, -23);
        ctx.lineTo(7, -19);
      } else if (mood === 'eager' || mood === 'happy') {
        ctx.moveTo(-17, -22);
        ctx.lineTo(-7, -24);
        ctx.moveTo(7, -24);
        ctx.lineTo(17, -22);
      } else {
        ctx.moveTo(-16, -21);
        ctx.lineTo(-7, -21);
        ctx.moveTo(7, -21);
        ctx.lineTo(16, -21);
      }
      ctx.stroke();

      ctx.strokeStyle = '#292524';
      ctx.fillStyle = '#292524';
      ctx.lineWidth = 2.2;
      if (mood === 'happy') {
        // Mắt cười cong rạng rỡ ^ ^
        ctx.beginPath();
        ctx.arc(-11, -11, 5.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(11, -11, 5.2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else if (isBlinking) {
        ctx.beginPath();
        ctx.moveTo(-16, -12);
        ctx.lineTo(-6, -12);
        ctx.moveTo(6, -12);
        ctx.lineTo(16, -12);
        ctx.stroke();
      } else {
        const pupilShiftY = 1.4; // Khẽ nhìn xuống quầy món đang nấu
        ctx.beginPath();
        ctx.arc(-11 + pupilShiftX * 0.45, -12 + pupilShiftY, 3.3, 0, Math.PI * 2);
        ctx.arc(11 + pupilShiftX * 0.45, -12 + pupilShiftY, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(-12 + pupilShiftX * 0.45, -13.1 + pupilShiftY, 1.25, 0, Math.PI * 2);
        ctx.arc(10 + pupilShiftX * 0.45, -13.1 + pupilShiftY, 1.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Giọt mồ hôi & đồng hồ nhỏ khi sốt ruột (< 30% kiên nhẫn)
      if (mood === 'impatient') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(22, -20 + Math.sin(this.timeSec * 6) * 2, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-34, 18, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-34, 18);
        ctx.lineTo(-34, 13);
        ctx.moveTo(-34, 18);
        ctx.lineTo(-30, 18);
        ctx.stroke();
      }

      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      if (mood === 'happy') {
        ctx.arc(0, -1, 8.5, 0.1 * Math.PI, 0.9 * Math.PI);
      } else if (mood === 'eager') {
        ctx.arc(0, -1, 7, 0.12 * Math.PI, 0.88 * Math.PI);
      } else if (mood === 'impatient' || mood === 'disappointed') {
        ctx.arc(0, 6.5, 6, 1.15 * Math.PI, 1.85 * Math.PI);
      } else {
        ctx.arc(0, 0, 5.5, 0.15 * Math.PI, 0.85 * Math.PI);
      }
      ctx.stroke();
    }

    // Khách nâng túi đồ/khay mang về khi nhận xong món
    if (holdingTakeoutBag) {
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-18, 22, 36, 26);
      ctx.strokeRect(-18, 22, 36, 26);
      ctx.beginPath();
      ctx.arc(0, 22, 8, Math.PI, 0);
      ctx.stroke();
    }
  }

  private renderExpressiveCustomer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: StageRenderState
  ): void {
    const order = state.currentOrder!;
    const profile =
      CUSTOMERS_STORY_CONFIG.find((c) => c.id === order.customerId) ?? CUSTOMERS_STORY_CONFIG[0]!;

    const enterT = this.customerEntranceAnim;
    const heightFit = Math.min(1, Math.max(0.66, h / 275));
    const scale = (0.86 + enterT * 0.14) * heightFit;
    const breathY = Math.sin(this.timeSec * 2.15) * 2.2;
    const cx = w * 0.5;
    const cy = h * 0.44 + (1 - enterT) * 16 + breathY;

    const patienceRatio =
      order.maxPatienceSec > 0 ? order.remainingPatienceSec / order.maxPatienceSec : 1;

    let mood: CustomerMood = 'waiting';
    if (state.customerReactionTimer > 0) {
      mood = state.customerReactionPositive ? 'happy' : 'disappointed';
    } else if (patienceRatio < 0.3) {
      mood = 'impatient';
    } else if (this.customerStaySec < 3.0) {
      mood = 'eager';
    }

    const stationOffsetMap: Record<StationId, number> = {
      noodle: -3.5,
      grill: -1,
      fryer: 2,
      drink: 4.2
    };
    const pupilShiftX = stationOffsetMap[state.activeStation];

    ctx.save();
    ctx.globalAlpha = 0.32 + enterT * 0.68;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Hào quang vàng dịu sau lưng Khách VIP cuối ca đêm
    if (order.isVip) {
      const haloR = 76 + Math.sin(this.timeSec * 3.5) * 6;
      const halo = ctx.createRadialGradient(0, 8, 12, 0, 8, haloR);
      halo.addColorStop(0, 'rgba(253, 224, 71, 0.38)');
      halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 8, haloR, 0, Math.PI * 2);
      ctx.fill();
    }

    this.drawCustomerPortrait(
      ctx,
      profile,
      mood,
      pupilShiftX,
      this.blinkCloseSec > 0,
      false
    );

    if (order.isVip) {
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('👑', 0, -56);
    }

    ctx.restore();
  }

  private renderLayer3CounterAndActiveStation(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    state: StageRenderState
  ): void {
    const counterTop = h * 0.59;
    if (
      !this.tryDrawCustomSprite(
        ctx,
        'fg_wood_counter',
        w * 0.5,
        (counterTop + h) * 0.5,
        w,
        h - counterTop,
        false,
        false
      )
    ) {
      const woodGrad = ctx.createLinearGradient(0, counterTop, 0, h);
      woodGrad.addColorStop(0, '#7c4a27');
      woodGrad.addColorStop(0.25, '#5c3419');
      woodGrad.addColorStop(1, '#361d0d');
      ctx.fillStyle = woodGrad;
      ctx.fillRect(0, counterTop, w, h - counterTop);

      ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
      ctx.fillRect(0, counterTop, w, 3);

      // Vân gỗ ngang tự nhiên trên mặt quầy
      ctx.strokeStyle = 'rgba(42, 22, 10, 0.32)';
      ctx.lineWidth = 1.4;
      for (let gy = counterTop + 14; gy < h; gy += 18) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy + Math.sin(gy * 0.1) * 2);
        ctx.stroke();
      }
    }

    // Quầng sáng ấm 2700K dao động khi bếp hầm/than hồng/chảo dầu đang hoạt động
    const isHeatActive =
      (state.activeStation === 'noodle' && Boolean(state.workspace.noodle.broth)) ||
      (state.activeStation === 'grill' && state.workspace.grill.isOnGrill) ||
      (state.activeStation === 'fryer' && state.workspace.fryer.basketSubmerged);
    const flicker = isHeatActive ? 0.2 + Math.sin(this.timeSec * 6.5) * 0.05 : 0.13;
    const warmPool = ctx.createRadialGradient(w * 0.5, h * 0.78, 12, w * 0.5, h * 0.78, w * 0.38);
    warmPool.addColorStop(0, `rgba(251, 146, 60, ${flicker.toFixed(3)})`);
    warmPool.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = warmPool;
    ctx.fillRect(0, counterTop, w, h - counterTop);

    // Khay gỗ phục vụ Combo đặt bên góc phải mặt quầy (sử dụng prop_combo_tray.webp khi bật)
    this.tryDrawCustomSprite(ctx, 'prop_combo_tray', w * 0.85, h * 0.83, Math.min(116, w * 0.22), 52, false, false);

    const cx = w * 0.5;
    const cy = h * 0.79;

    if (state.activeStation === 'noodle') {
      this.drawNoodleStationArtwork(ctx, cx, cy, state.workspace);
    } else if (state.activeStation === 'grill') {
      this.drawGrillStationArtwork(ctx, cx, cy, state.workspace, state.goldenZoneBonus);
    } else if (state.activeStation === 'fryer') {
      this.drawFryerStationArtwork(ctx, cx, cy, state.workspace, state.goldenZoneBonus);
    } else {
      this.drawDrinkStationArtwork(ctx, cx, cy, state.workspace);
    }
  }

  private drawNoodleStationArtwork(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ws: StationWorkspace
  ): void {
    const nd = ws.noodle;
    const r = Math.min(68, this.viewH * 0.18) * nd.springScale;

    // Bóng đổ tiếp xúc mềm dưới đáy tô gốm
    ctx.fillStyle = 'rgba(15, 8, 4, 0.5)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.36, r * 1.15, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!this.tryDrawCustomSprite(ctx, 'noodle_bowl_ceramic', cx, cy, r * 2.1, r * 2.1, false)) {
      const bowlGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.15, cx, cy, r);
      bowlGrad.addColorStop(0, '#362f2c');
      bowlGrad.addColorStop(1, '#181412');
      ctx.fillStyle = bowlGrad;
      ctx.strokeStyle = '#d6a354';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (nd.broth) {
      const fillRatio = Math.max(0.15, nd.brothFill01);
      const brothR = r * 0.87 * (0.65 + fillRatio * 0.35);
      if (!this.tryDrawCustomSprite(ctx, `broth_${nd.broth}`, cx, cy, brothR * 2.05, brothR * 2.05, false)) {
        const br = NOODLE_BROTHS.find((b) => b.id === nd.broth);
        const bg = ctx.createRadialGradient(cx - brothR * 0.2, cy - brothR * 0.2, 4, cx, cy, brothR);
        bg.addColorStop(0, br ? br.rimColor : '#fef08a');
        bg.addColorStop(0.65, br ? br.color : 'rgba(234, 179, 8, 0.78)');
        bg.addColorStop(1, 'rgba(69, 26, 3, 0.85)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(cx, cy, brothR, 0, Math.PI * 2);
        ctx.fill();

        // Đặc trưng váng bóng & ánh dầu cho từng loại nước dùng
        if (nd.broth === 'spicy_red') {
          ctx.fillStyle = 'rgba(254, 202, 202, 0.45)';
          for (let i = 0; i < 6; i++) {
            const ang = i * 1.05 + this.timeSec * 0.35;
            ctx.beginPath();
            ctx.arc(cx + Math.cos(ang) * brothR * 0.56, cy + Math.sin(ang) * brothR * 0.48, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (nd.broth === 'miso_cream') {
          ctx.strokeStyle = 'rgba(255, 251, 235, 0.36)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, brothR * 0.74, 0.2, 1.5);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(254, 249, 195, 0.45)';
          ctx.beginPath();
          ctx.ellipse(cx - brothR * 0.32, cy - brothR * 0.3, brothR * 0.2, brothR * 0.08, -0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Gợn sóng lan tỏa mặt nước hầm khi vừa chan muôi
      if (nd.rippleAnim > 0) {
        const ripR = brothR * (0.28 + (1 - nd.rippleAnim) * 0.65);
        ctx.save();
        ctx.strokeStyle = `rgba(255, 251, 235, ${(nd.rippleAnim * 0.6).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, ripR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Dòng nước hầm đang rót từ muôi xuống tô
      if (nd.brothFill01 < 0.92) {
        const br = NOODLE_BROTHS.find((b) => b.id === nd.broth);
        ctx.save();
        ctx.strokeStyle = br ? br.rimColor : '#fde68a';
        ctx.lineWidth = 6 * (1 - nd.brothFill01 * 0.5);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + r * 0.55, cy - r * 1.15);
        ctx.quadraticCurveTo(cx + r * 0.2, cy - r * 0.55, cx, cy);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (nd.base) {
      if (!this.tryDrawCustomSprite(ctx, `noodle_base_${nd.base}`, cx, cy, r * 1.52, r * 1.52, false)) {
        ctx.strokeStyle =
          nd.base === 'pho'
            ? '#f8fafc'
            : nd.base === 'glass'
            ? 'rgba(254, 249, 195, 0.78)'
            : '#facc15';
        ctx.lineWidth = nd.base === 'pho' ? 5.2 : 3.2;
        ctx.lineCap = 'round';
        for (let i = -3; i <= 3; i++) {
          ctx.beginPath();
          ctx.arc(cx + i * 5.2, cy + 3, r * 0.52, 0.18 * Math.PI, 0.92 * Math.PI);
          ctx.stroke();
        }
      }
    }

    if (nd.toppings.includes('chashu_pork')) {
      if (!this.tryDrawCustomSprite(ctx, 'top_chashu_pork', cx - r * 0.22, cy - r * 0.18, r, r, false)) {
        for (let i = 0; i < 3; i++) {
          const sx = cx - r * 0.36 + i * 14;
          const sy = cy - r * 0.26 + i * 6;
          ctx.fillStyle = '#9a3412';
          ctx.strokeStyle = '#fed7aa';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 16, 11, -0.35 + i * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255, 237, 213, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 9, 5, -0.35 + i * 0.14, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    if (nd.toppings.includes('soft_egg')) {
      if (!this.tryDrawCustomSprite(ctx, 'top_soft_egg', cx + r * 0.32, cy - r * 0.2, r * 0.85, r * 0.85, false)) {
        const ex = cx + r * 0.32;
        const ey = cy - r * 0.2;
        ctx.fillStyle = '#fffbeb';
        ctx.strokeStyle = '#d6a354';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(ex, ey, 16, 13, 0.22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const yolkG = ctx.createRadialGradient(ex - 2, ey - 2, 1.5, ex, ey, 8.5);
        yolkG.addColorStop(0, '#fde047');
        yolkG.addColorStop(0.55, '#f97316');
        yolkG.addColorStop(1, '#c2410c');
        ctx.fillStyle = yolkG;
        ctx.beginPath();
        ctx.arc(ex, ey, 7.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(ex - 2.6, ey - 2.6, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (nd.toppings.includes('red_shrimp')) {
      if (!this.tryDrawCustomSprite(ctx, 'top_red_shrimp', cx - r * 0.22, cy + r * 0.26, r * 0.85, r * 0.85, false)) {
        const rx = cx - r * 0.2;
        const ry = cy + r * 0.25;
        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(rx, ry, 13, 0.18 * Math.PI, 1.38 * Math.PI);
        ctx.stroke();
        ctx.strokeStyle = '#ffe4e6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, ry, 13, 0.35 * Math.PI, 1.2 * Math.PI);
        ctx.stroke();
      }
    }

    if (nd.toppings.includes('scallion_herbs')) {
      if (!this.tryDrawCustomSprite(ctx, 'top_scallion_herbs', cx, cy, r * 0.9, r * 0.9, false)) {
        for (let i = 0; i < 10; i++) {
          const ang = i * 0.66;
          const dist = 6 + (i % 3) * 6;
          const sx = cx + Math.cos(ang) * dist;
          const sy = cy + Math.sin(ang) * dist * 0.85;
          ctx.fillStyle = i % 2 === 0 ? '#22c55e' : '#4ade80';
          ctx.beginPath();
          ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#dcfce7';
          ctx.beginPath();
          ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private drawGrillStationArtwork(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ws: StationWorkspace,
    goldenZoneBonus: number
  ): void {
    const gr = ws.grill;
    const gw = Math.min(216, this.viewW * 0.56);
    const gh = Math.min(106, this.viewH * 0.27);

    const emberPulse = 0.72 + Math.sin(this.timeSec * 5.2) * 0.18;
    if (!this.tryDrawCustomSprite(ctx, 'grill_grate_charcoal', cx, cy, gw * 1.15, gh * 1.35, true)) {
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(cx - gw * 0.5, cy - gh * 0.5, gw, gh);
      const coalGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, gw * 0.52);
      coalGrad.addColorStop(0, `rgba(251, 146, 60, ${emberPulse.toFixed(3)})`);
      coalGrad.addColorStop(0.6, `rgba(220, 38, 38, ${(emberPulse * 0.85).toFixed(3)})`);
      coalGrad.addColorStop(1, 'rgba(69, 10, 10, 0.9)');
      ctx.fillStyle = coalGrad;
      ctx.fillRect(cx - gw * 0.44, cy - gh * 0.4, gw * 0.88, gh * 0.8);

      // Các viên than hồng sáng nhịp nhàng dưới vỉ sắt
      for (let i = -3; i <= 3; i++) {
        const glow = 0.55 + Math.sin(this.timeSec * 4 + i * 1.3) * 0.25;
        ctx.fillStyle = `rgba(253, 224, 71, ${glow.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx + i * (gw * 0.11), cy + (i % 2) * 10, 9, 5, 0.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = '#78716c';
      ctx.lineWidth = 3;
      for (let x = -gw * 0.42; x <= gw * 0.42; x += 18) {
        ctx.beginPath();
        ctx.moveTo(cx + x, cy - gh * 0.48);
        ctx.lineTo(cx + x, cy + gh * 0.48);
        ctx.stroke();
      }
    }

    if (gr.base) {
      const currentHeat = gr.activeSide === 'A' ? gr.sideAHeat : gr.sideBHeat;
      const gMin = Math.max(40, 68 - goldenZoneBonus * 0.5);
      const gMax = Math.min(105, 88 + goldenZoneBonus * 0.5);
      const liftY = Math.sin(gr.flipAnim * Math.PI) * -26;
      const flipScaleY = Math.max(0.28, Math.abs(Math.cos(gr.flipAnim * Math.PI)));

      ctx.save();
      ctx.translate(cx, cy + liftY);
      ctx.scale(1, flipScaleY);

      const baseSpriteKey =
        gr.base === 'pork_skewer'
          ? 'grill_pork_skewer'
          : gr.base === 'beef_mushroom'
          ? 'grill_beef_mushroom'
          : 'grill_garlic_bread';

      const itemW = Math.min(152, gw * 0.72);
      const itemH = Math.min(82, gh * 0.78);
      const drewCustomGrill = this.tryDrawCustomSprite(ctx, baseSpriteKey, 0, 0, itemW, itemH, true, true);
      if (!drewCustomGrill) {
        if (gr.base !== 'garlic_bread') {
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-72, 0);
          ctx.lineTo(72, 0);
          ctx.stroke();
        }

        let bodyColor = gr.base === 'garlic_bread' ? '#fef08a' : gr.base === 'beef_mushroom' ? '#991b1b' : '#fca5a5';
        if (currentHeat >= gMin && currentHeat <= gMax) {
          bodyColor = gr.base === 'garlic_bread' ? '#d97706' : '#9a3412';
        } else if (currentHeat > gMax) {
          bodyColor = '#292524';
        } else if (currentHeat >= 35) {
          bodyColor = '#c2410c';
        }

        ctx.fillStyle = bodyColor;
        if (gr.base === 'garlic_bread') {
          ctx.beginPath();
          ctx.ellipse(0, 0, 56, 23, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (gr.base === 'beef_mushroom') {
          for (let i = -2; i <= 2; i++) {
            ctx.fillStyle = '#fef3c7';
            ctx.fillRect(i * 22 - 4, -20, 8, 40);
            ctx.fillStyle = bodyColor;
            ctx.beginPath();
            ctx.ellipse(i * 22, 0, 11, 14, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.ellipse(i * 21, 0, 12.5, 16.5, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Vệt cháy cạnh cánh gián / sém khét hiển thị trực quan trên cả ảnh .webp lẫn Canvas
      if (currentHeat >= gMin) {
        if (currentHeat > gMax && drewCustomGrill) {
          ctx.fillStyle = 'rgba(28, 25, 23, 0.56)';
          ctx.beginPath();
          ctx.ellipse(0, 0, 56, 22, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = currentHeat > gMax ? 'rgba(12, 10, 9, 0.85)' : 'rgba(69, 26, 3, 0.55)';
        ctx.lineWidth = 2.4;
        for (let s = -36; s <= 36; s += 18) {
          ctx.beginPath();
          ctx.moveTo(s - 4, -12);
          ctx.lineTo(s + 4, 12);
          ctx.stroke();
        }
      }

      // Lớp ánh bóng Specular Glaze khi quét sốt (kèm vệt quét bóng trượt mượt theo glazeAnim)
      if (gr.glaze) {
        if (!this.tryDrawCustomSprite(ctx, `glaze_${gr.glaze}`, 0, 0, itemW * 0.96, itemH * 0.92, false)) {
          const gl = GRILL_GLAZES.find((g) => g.id === gr.glaze);
          ctx.fillStyle = gl ? gl.color : '#f59e0b';
          ctx.globalAlpha = 0.52 + gr.glazeAnim * 0.2;
          ctx.beginPath();
          ctx.ellipse(0, -2, 50, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          const sweepX = -10 + (1 - gr.glazeAnim) * 18 - (gr.glazeAnim > 0 ? 18 : 0);
          ctx.globalAlpha = 0.72 + gr.glazeAnim * 0.25;
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.ellipse(sweepX, -7, 24 + gr.glazeAnim * 8, 3.2, -0.06, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      if (gr.sesame) {
        if (!this.tryDrawCustomSprite(ctx, 'top_toasted_sesame', 0, 0, itemW * 0.86, itemH * 0.82, false)) {
          ctx.fillStyle = '#fef9c3';
          for (let i = -5; i <= 5; i++) {
            ctx.beginPath();
            ctx.ellipse(i * 8.5, (i % 2) * 5 - 2, 2.4, 1.4, 0.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      // Vòng hào quang vàng dịu báo hiệu đang ở đúng Vùng Vàng Giòn (Golden Zone)
      if (currentHeat >= gMin && currentHeat <= gMax) {
        const ringAlpha = 0.45 + Math.sin(this.timeSec * 8) * 0.25;
        ctx.strokeStyle = `rgba(253, 224, 71, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 66, 26, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      this.drawHeatMeterBar(
        ctx,
        cx - gw * 0.5,
        Math.max(this.viewH * 0.60, cy - gh * 0.66),
        gw,
        `Mặt A: ${Math.round(gr.sideAHeat)}%${gr.activeSide === 'A' ? ' 🔥' : ''}`,
        gr.sideAHeat,
        gMin,
        gMax
      );
      this.drawHeatMeterBar(
        ctx,
        cx - gw * 0.5,
        Math.min(this.viewH - 14, cy + gh * 0.54),
        gw,
        `Mặt B: ${Math.round(gr.sideBHeat)}%${gr.activeSide === 'B' ? ' 🔥' : ''}`,
        gr.sideBHeat,
        gMin,
        gMax
      );
    }
  }

  private drawFryerStationArtwork(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ws: StationWorkspace,
    goldenZoneBonus: number
  ): void {
    const fr = ws.fryer;
    const vw = Math.min(198, this.viewW * 0.52);
    const vh = Math.min(104, this.viewH * 0.26);

    if (!this.tryDrawCustomSprite(ctx, 'fryer_oil_vat', cx, cy, vw * 1.15, vh * 1.35, true)) {
      ctx.fillStyle = '#52525b';
      ctx.fillRect(cx - vw * 0.5 - 6, cy - vh * 0.5 - 6, vw + 12, vh + 12);
      const oilGrad = ctx.createLinearGradient(0, cy - vh * 0.5, 0, cy + vh * 0.5);
      oilGrad.addColorStop(0, '#facc15');
      oilGrad.addColorStop(0.55, '#d97706');
      oilGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = oilGrad;
      ctx.fillRect(cx - vw * 0.5, cy - vh * 0.5, vw, vh);

      // Sóng nhiệt lấp lánh trên mặt dầu 180°C
      ctx.strokeStyle = 'rgba(254, 249, 195, 0.35)';
      ctx.lineWidth = 1.5;
      for (let i = -1; i <= 1; i++) {
        const sy = cy + i * 22;
        const shift = Math.sin(this.timeSec * 4.5 + i * 2) * 8;
        ctx.beginPath();
        ctx.moveTo(cx - vw * 0.32 + shift, sy);
        ctx.lineTo(cx + vw * 0.25 + shift, sy);
        ctx.stroke();
      }
    }

    if (fr.base) {
      const fMin = Math.max(40, 70 - goldenZoneBonus * 0.5);
      const fMax = Math.min(105, 90 + goldenZoneBonus * 0.5);
      const liftOffset = -24 + fr.basketDepth01 * 28;
      const shakeX = fr.coatBurstAnim > 0 ? Math.sin(fr.coatBurstAnim * Math.PI * 6) * 5 * fr.coatBurstAnim : 0;
      ctx.save();
      ctx.translate(cx + shakeX, cy + liftOffset);

      // Tay cầm & khung lưới inox giỏ chiên
      ctx.strokeStyle = '#d4d4d8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(56, 0);
      ctx.lineTo(78, -14);
      ctx.stroke();
      ctx.strokeStyle = '#e4e4e7';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-56, -26, 112, 52);

      const fryW = Math.min(116, vw * 0.62);
      const fryH = Math.min(82, vh * 0.78);
      const frySpriteKey = `fry_${fr.base}`;
      const drewCustomFry = this.tryDrawCustomSprite(ctx, frySpriteKey, 0, 0, fryW, fryH, false, true);
      if (!drewCustomFry) {
        let pieceColor = '#fef3c7';
        if (fr.fryHeat >= fMin && fr.fryHeat <= fMax) pieceColor = '#d97706';
        else if (fr.fryHeat > fMax) pieceColor = '#451a03';
        else if (fr.fryHeat >= 35) pieceColor = '#f59e0b';

        ctx.fillStyle = pieceColor;
        if (fr.base === 'golden_gyoza') {
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.arc(i * 30, 4, 15, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#92400e';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        } else if (fr.base === 'potato_wedges') {
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.ellipse(i * 18, (i % 2) * 5, 8, 17, 0.35 + i * 0.12, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.ellipse(i * 29, 0, 16, 13, i * 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fffbeb';
            ctx.fillRect(i * 29 + 11, -3, 7, 5);
            ctx.fillStyle = pieceColor;
          }
        }
      } else if (fr.fryHeat > fMax) {
        ctx.fillStyle = 'rgba(41, 20, 5, 0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 48, 20, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (fr.coat) {
        if (!this.tryDrawCustomSprite(ctx, `coat_${fr.coat}`, 0, 0, fryW * 0.94, fryH * 0.88, false)) {
          const ct = FRYER_COATS.find((c) => c.id === fr.coat);
          ctx.fillStyle = ct ? ct.color : '#fbbf24';
          ctx.globalAlpha = 0.68;
          ctx.beginPath();
          ctx.ellipse(0, 0, 45, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      // Vòng hào quang vàng dịu báo hiệu độ giòn 180°C hoàn hảo
      if (fr.fryHeat >= fMin && fr.fryHeat <= fMax) {
        const ringAlpha = 0.45 + Math.sin(this.timeSec * 8) * 0.25;
        ctx.strokeStyle = `rgba(253, 224, 71, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 2.6;
        ctx.strokeRect(-60, -30, 120, 60);
      }
      ctx.restore();

      this.drawHeatMeterBar(
        ctx,
        cx - vw * 0.5,
        cy - vh * 0.68,
        vw,
        `Độ giòn 180°C: ${Math.round(fr.fryHeat)}%`,
        fr.fryHeat,
        fMin,
        fMax
      );
    }
  }

  private drawDrinkStationArtwork(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    ws: StationWorkspace
  ): void {
    const dr = ws.drink;
    const cupH = Math.min(110, this.viewH * 0.29);
    const cupW = Math.round(cupH * 0.71);
    const topY = cy - cupH * 0.52;

    // Bóng đổ tiếp xúc mềm dưới đáy ly
    ctx.fillStyle = 'rgba(15, 8, 4, 0.44)';
    ctx.beginPath();
    ctx.ellipse(cx, topY + cupH + 4, cupW * 0.56, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cần dập nắp cơ học phía trên bên phải ly
    const leverDrop = Math.sin(dr.leverPressAnim * Math.PI) * 28;
    ctx.save();
    ctx.fillStyle = '#52525b';
    ctx.fillRect(cx + cupW * 0.64, topY - 22, 12, cupH + 22);
    ctx.fillStyle = '#d4d4d8';
    ctx.fillRect(cx - cupW * 0.56, topY - 24 + leverDrop, cupW * 1.24, 9);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx + cupW * 0.72, topY - 20 + leverDrop, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (dr.liquid) {
      const fillH = (cupH - 16) * Math.max(0.12, dr.liquidFill01);
      const liqTop = topY + cupH - fillH;
      const liqCenterY = liqTop + fillH * 0.5;
      if (!this.tryDrawCustomSprite(ctx, `liquid_${dr.liquid}`, cx, liqCenterY, cupW * 0.96, fillH * 1.06, false, false)) {
        const lq = DRINK_LIQUIDS.find((l) => l.id === dr.liquid);
        const grad = ctx.createLinearGradient(0, liqTop, 0, topY + cupH);
        grad.addColorStop(0, lq ? lq.topColor : '#fb923c');
        grad.addColorStop(0.55, lq ? lq.topColor : '#fb923c');
        grad.addColorStop(1, lq ? lq.bottomColor : '#c2410c');
        ctx.fillStyle = grad;
        const topRatio = (liqTop - topY) / cupH;
        const halfTopW = cupW * (0.48 - topRatio * 0.1);
        ctx.beginPath();
        ctx.moveTo(cx - halfTopW, liqTop);
        ctx.lineTo(cx + halfTopW, liqTop);
        ctx.lineTo(cx + cupW * 0.36, topY + cupH);
        ctx.lineTo(cx - cupW * 0.36, topY + cupH);
        ctx.closePath();
        ctx.fill();

        // Vân đường đen đặc trưng cho Trà Sữa Đường Đen
        if (dr.liquid === 'brown_sugar_milk') {
          ctx.strokeStyle = 'rgba(69, 26, 3, 0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - 22, liqTop + 18);
          ctx.quadraticCurveTo(cx - 8, liqTop + 34, cx - 18, topY + cupH - 12);
          ctx.moveTo(cx + 18, liqTop + 14);
          ctx.quadraticCurveTo(cx + 6, liqTop + 36, cx + 16, topY + cupH - 10);
          ctx.stroke();
        }
      }
    }

    if (dr.hasIce) {
      const iceDropY = dr.iceDropAnim * -22;
      if (!this.tryDrawCustomSprite(ctx, 'drink_ice_cubes', cx, topY + cupH * 0.42 + iceDropY, cupW * 0.72, cupH * 0.56, false)) {
        for (let i = 0; i < 4; i++) {
          const ix = cx - 19 + (i % 2) * 21;
          const iy = topY + 24 + Math.floor(i / 2) * 19 + iceDropY;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
          ctx.fillRect(ix, iy, 15, 14);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(ix + 1, iy + 1, 13, 12);
        }
      }
    }

    if (dr.topping) {
      const topBounce = dr.toppingDropAnim * -16;
      const topSpriteKey =
        dr.topping === 'boba_pearls'
          ? 'dtop_boba_pearls'
          : dr.topping === 'peach_slices'
          ? 'dtop_peach_slices'
          : '';
      const ty =
        dr.topping === 'boba_pearls'
          ? topY + cupH - 13
          : dr.topping === 'peach_slices'
          ? topY + 28
          : topY + cupH * 0.56;

      if (!topSpriteKey || !this.tryDrawCustomSprite(ctx, topSpriteKey, cx, ty + topBounce, cupW * 0.74, 34, false)) {
        if (dr.topping === 'boba_pearls') {
          ctx.fillStyle = '#292524';
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.arc(cx + i * 9, ty + (i % 2) * 3, 4.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.45)';
            ctx.beginPath();
            ctx.arc(cx + i * 9 - 1.5, ty + (i % 2) * 3 - 1.5, 1.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#292524';
          }
        } else if (dr.topping === 'peach_slices') {
          ctx.fillStyle = '#fb923c';
          ctx.strokeStyle = '#ffedd5';
          ctx.lineWidth = 1.2;
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.arc(cx + i * 14, ty + topBounce, 8, 0.1 * Math.PI, 1.15 * Math.PI);
            ctx.fill();
            ctx.stroke();
          }
        } else {
          // Thạch dừa giòn lơ lửng giữa ly
          ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
          for (let i = -2; i <= 2; i++) {
            ctx.fillRect(cx + i * 10 - 3, ty + (i % 2) * 8 + topBounce, 7, 7);
          }
        }
      }
    }

    // Thành ly trong suốt + giọt sương lạnh đọng ngoài thành ly
    if (!this.tryDrawCustomSprite(ctx, 'drink_clear_cup', cx, topY + cupH * 0.5, cupW * 1.12, cupH * 1.06, false)) {
      ctx.strokeStyle = 'rgba(240, 249, 255, 0.88)';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(cx - cupW * 0.5, topY);
      ctx.lineTo(cx + cupW * 0.5, topY);
      ctx.lineTo(cx + cupW * 0.38, topY + cupH);
      ctx.lineTo(cx - cupW * 0.38, topY + cupH);
      ctx.closePath();
      ctx.stroke();

      if (dr.hasIce || dr.liquid) {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.62)';
        const drops: readonly [number, number][] = [
          [-24, 34],
          [-16, 62],
          [22, 42],
          [18, 76],
          [-8, 86]
        ];
        for (const [dx, dy] of drops) {
          ctx.beginPath();
          ctx.arc(cx + dx, topY + dy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (dr.sealed) {
      if (!this.tryDrawCustomSprite(ctx, 'drink_sealed_lid', cx, topY - 4, cupW * 1.12, 34, false)) {
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(cx - cupW * 0.54, topY - 4, cupW * 1.08, 6);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(cx + 6, topY - 26);
        ctx.lineTo(cx - 2, topY + 18);
        ctx.stroke();
      }
    }
  }

  private drawHeatMeterBar(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    label: string,
    heat: number,
    goldMin: number,
    goldMax: number
  ): void {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(x, y, width, 11);

    const gx = x + (goldMin / 120) * width;
    const gw = ((goldMax - goldMin) / 120) * width;
    ctx.fillStyle = 'rgba(34, 197, 94, 0.48)';
    ctx.fillRect(gx, y, gw, 11);

    const fillW = Math.min(width, (Math.max(0, heat) / 120) * width);
    ctx.fillStyle =
      heat >= goldMin && heat <= goldMax ? '#22c55e' : heat > goldMax ? '#ef4444' : '#f59e0b';
    ctx.fillRect(x, y + 2, fillW, 7);

    ctx.textAlign = 'left';
    ctx.font = 'bold 10.5px sans-serif';
    ctx.strokeStyle = 'rgba(15, 10, 6, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeText(label, x + 4, y - 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillText(label, x + 4, y - 3);
    ctx.restore();
  }
}

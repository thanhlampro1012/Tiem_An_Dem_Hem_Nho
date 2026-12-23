/**
 * Cửa cuốn của quán: hạ xuống thì đêm chưa bắt đầu, kéo lên thì mở bán.
 * Kéo theo tay 1:1, thả ra thì đi tiếp theo đà.
 */
export interface ShutterDeps {
  onOpened: () => void;
  onRattle: (strength: number) => void;
  onSlam: () => void;
}

const SLAT_PX = 34;
const OPEN_AT = 0.2;

export class Shutter {
  private readonly root = document.getElementById('shutter');
  private readonly curtain = document.getElementById('shutter-curtain');
  private readonly reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private readonly deps: ShutterDeps;
  private readonly cleanups: (() => void)[] = [];
  private closed = true;
  /** 0 là đóng kín, 1 là cuộn hết lên trên. */
  private pos = 0;
  private vel = 0;
  private target = 0;
  private raf = 0;
  private lastMs = 0;
  private lastSlat = 0;
  private drag: { id: number; y: number; from: number; lastY: number; lastT: number; v: number; moved: boolean } | null = null;

  constructor(deps: ShutterDeps) {
    this.deps = deps;
    this.listen(document.getElementById('btn-shutter'), 'click', () => this.open());
    this.listen(this.root, 'pointerdown', (e) => this.onDown(e as PointerEvent));
    this.listen(this.root, 'pointermove', (e) => this.onMove(e as PointerEvent));
    this.listen(this.root, 'pointerup', (e) => this.onUp(e as PointerEvent));
    this.listen(this.root, 'pointercancel', (e) => this.onUp(e as PointerEvent));
  }

  private listen(target: HTMLElement | null, type: string, fn: (e: Event) => void): void {
    if (!target) return;
    target.addEventListener(type, fn);
    this.cleanups.push(() => target.removeEventListener(type, fn));
  }

  public isClosed(): boolean {
    return this.closed;
  }

  public open(initialVel = 0): void {
    if (!this.closed) return;
    this.closed = false;
    this.root?.classList.add('opening');
    this.target = 1;
    this.vel = initialVel;
    this.deps.onOpened();
    this.run();
  }

  public close(): void {
    this.closed = true;
    this.root?.classList.remove('hidden');
    this.root?.classList.remove('opening');
    this.target = 0;
    this.vel = 0;
    this.run();
  }

  public focusHandle(): void {
    document.getElementById('btn-shutter')?.focus?.({ preventScroll: true });
  }

  public dispose(): void {
    for (const off of this.cleanups) off();
    this.cleanups.length = 0;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private height(): number {
    return Math.max(1, this.root?.clientHeight || window.innerHeight || 1);
  }

  private onDown(e: PointerEvent): void {
    if (!this.closed || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (e.target instanceof Element && e.target.closest('button')) return;
    this.drag = { id: e.pointerId, y: e.clientY, from: this.pos, lastY: e.clientY, lastT: e.timeStamp, v: 0, moved: false };
    this.root?.setPointerCapture?.(e.pointerId);
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const h = this.height();
    let p = d.from + (d.y - e.clientY) / h;
    if (p < 0) p = -0.02 * (1 - 1 / (1 - p * 12));
    if (Math.abs(e.clientY - d.y) > 6) d.moved = true;
    const dtMs = Math.max(1, e.timeStamp - d.lastT);
    d.v = d.v * 0.6 + ((d.lastY - e.clientY) / h / dtMs) * 1000 * 0.4;
    d.lastY = e.clientY;
    d.lastT = e.timeStamp;
    this.pos = Math.min(1, p);
    this.paint();
  }

  private onUp(e: PointerEvent): void {
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    const projected = this.pos + d.v * 0.18;
    if (d.moved && projected > OPEN_AT) {
      this.open(Math.max(0.4, d.v));
      return;
    }
    this.target = 0;
    this.vel = d.v;
    this.run();
  }

  private run(): void {
    if (this.reduced || typeof requestAnimationFrame !== 'function') {
      this.pos = this.target;
      this.paint();
      this.settle();
      return;
    }
    this.lastMs = 0;
    if (!this.raf) this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private tick(t: number): void {
    this.raf = 0;
    const dt = this.lastMs ? Math.min(0.034, (t - this.lastMs) / 1000) : 0.016;
    this.lastMs = t;
    if (this.target === 0 && !this.drag) {
      // Rơi xuống theo trọng lực rồi nảy nhẹ một cái khi chạm nền.
      this.vel -= 5.2 * dt;
      this.pos += this.vel * dt;
      if (this.pos <= 0) {
        this.pos = 0;
        if (this.vel < -0.5) {
          this.deps.onSlam();
          this.vel = -this.vel * 0.12;
        } else {
          this.vel = 0;
        }
      }
    } else {
      this.vel += ((1.06 - this.pos) * 16 - this.vel * 6.4) * dt;
      this.pos += this.vel * dt;
    }
    this.paint();
    const done = this.target === 1 ? this.pos >= 1 : this.pos === 0 && this.vel === 0;
    if (done) {
      this.settle();
      return;
    }
    this.raf = requestAnimationFrame((n) => this.tick(n));
  }

  private settle(): void {
    if (this.target === 1) this.root?.classList.add('hidden');
  }

  private paint(): void {
    if (this.curtain) this.curtain.style.transform = `translate3d(0, ${(-this.pos * 100).toFixed(3)}%, 0)`;
    const slat = Math.floor((this.pos * this.height()) / SLAT_PX);
    if (slat !== this.lastSlat) {
      this.lastSlat = slat;
      this.deps.onRattle(Math.min(1, 0.35 + Math.abs(this.vel) * 0.4));
    }
  }
}

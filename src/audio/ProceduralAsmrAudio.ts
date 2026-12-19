/**
 * Bộ tổng hợp Âm thanh ASMR Nấu Ăn & Mưa Đêm Lo-Fi bằng thuần Web Audio API (0 KB tệp ngoài)
 * Tự động tạm dừng khi ẩn tab trình duyệt (chuẩn xét duyệt Poki / CrazyGames / Mobile Safari).
 */
export class ProceduralAsmrAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private ambienceEnabled = true;
  private sfxVolume01 = 1.0;
  private ambienceVolume01 = 1.0;
  private rainGain: GainNode | null = null;
  private isPausedByVisibility = false;
  private lofiTimer: number | null = null;
  private chordStep = 0;

  constructor(
    initialEnabled = true,
    initialAmbience = true,
    initialSfxPct = 100,
    initialAmbPct = 100
  ) {
    this.enabled = initialEnabled;
    this.ambienceEnabled = initialAmbience;
    this.sfxVolume01 = Math.min(1, Math.max(0, initialSfxPct / 100));
    this.ambienceVolume01 = Math.min(1, Math.max(0, initialAmbPct / 100));
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.suspendForBackground();
        } else {
          this.resumeFromBackground();
        }
      });
    }
  }

  public setEnabled(flag: boolean): void {
    this.enabled = flag;
    this.syncAmbienceGain();
    if (this.ctx && flag && !this.isPausedByVisibility) {
      void this.ctx.resume();
    }
  }

  public setAmbienceEnabled(flag: boolean): void {
    this.ambienceEnabled = flag;
    this.syncAmbienceGain();
  }

  public setSfxVolume(pct: number): void {
    const safe = Number.isFinite(pct) ? pct : 100;
    this.sfxVolume01 = Math.min(1, Math.max(0, safe / 100));
  }

  public setAmbienceVolume(pct: number): void {
    const safe = Number.isFinite(pct) ? pct : 100;
    this.ambienceVolume01 = Math.min(1, Math.max(0, safe / 100));
    this.syncAmbienceGain();
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isAmbienceEnabled(): boolean {
    return this.ambienceEnabled;
  }

  private syncAmbienceGain(): void {
    if (!this.ctx || !this.rainGain) return;
    const active = this.enabled && this.ambienceEnabled && !this.isPausedByVisibility;
    const targetGain = active ? 0.032 * this.ambienceVolume01 : 0;
    this.rainGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.12);
  }

  private canPlaySfx(): boolean {
    return Boolean(
      this.enabled &&
        this.sfxVolume01 > 0.005 &&
        !this.isPausedByVisibility &&
        this.ctx &&
        this.ctx.state === 'running'
    );
  }

  public unlockOnUserGesture(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupRainAmbience();
      this.startLofiLoop();
    }
    if (this.ctx.state === 'suspended' && this.enabled && !this.isPausedByVisibility) {
      void this.ctx.resume();
    }
    this.syncAmbienceGain();
  }

  public suspendForBackground(): void {
    this.isPausedByVisibility = true;
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend();
    }
  }

  public resumeFromBackground(): void {
    this.isPausedByVisibility = false;
    if (this.ctx && this.enabled && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.syncAmbienceGain();
  }

  private setupRainAmbience(): void {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Bộ lọc Pink/Brown Noise mượt cho tiếng mưa đêm rả rích ngoài hiên
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.55;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 640;

    const gain = this.ctx.createGain();
    gain.gain.value = this.enabled && this.ambienceEnabled ? 0.032 * this.ambienceVolume01 : 0;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
    this.rainGain = gain;
  }

  private startLofiLoop(): void {
    if (typeof window === 'undefined' || this.lofiTimer !== null) return;
    // Vòng hợp âm Lo-fi Electric Piano ấm: Fmaj7 -> Em7 -> Dm7 -> Cmaj7
    const chords: readonly (readonly number[])[] = [
      [174.61, 220.0, 261.63, 329.63],
      [164.81, 196.0, 246.94, 293.66],
      [146.83, 174.61, 220.0, 261.63],
      [130.81, 164.81, 196.0, 246.94]
    ];
    this.lofiTimer = window.setInterval(() => {
      if (
        !this.enabled ||
        !this.ambienceEnabled ||
        this.ambienceVolume01 <= 0.005 ||
        this.isPausedByVisibility ||
        !this.ctx ||
        this.ctx.state !== 'running'
      ) {
        return;
      }
      const notes = chords[this.chordStep % chords.length]!;
      this.chordStep += 1;
      const now = this.ctx.currentTime;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      lp.connect(this.ctx.destination);

      const peakChordGain = Math.max(0.0002, 0.011 * this.ambienceVolume01);
      for (let idx = 0; idx < notes.length; idx++) {
        const freq = notes[idx]!;
        const startAt = now + idx * 0.045; // Rải phím nhẹ như Electric Piano
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startAt);
        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, startAt);

        const overGain = this.ctx.createGain();
        overGain.gain.setValueAtTime(0.14, startAt);

        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(peakChordGain, startAt + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.55);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(lp);
        osc.start(startAt);
        overtone.start(startAt);
        osc.stop(startAt + 2.6);
        overtone.stop(startAt + 2.6);
      }
    }, 3100);
  }

  public playTapPlop(pitch = 420): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, now + 0.08);
    gain.gain.setValueAtTime(Math.max(0.001, 0.055 * this.sfxVolume01), now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.1);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBrothPour(): void {
    // 1. Tiếng múc & rót nước hầm ấm áp có độ biến thiên tần số
    this.playSweptNoiseBurst(0.42, 360, 740, 0.068, 1.8);
    this.playTapPlop(310);
  }

  public playCharcoalSizzle(): void {
    // 2. Tiếng xèo xèo biến thiên khi đặt xiên / lật mặt trên vỉ than hồng
    this.playSweptNoiseBurst(0.36, 2100, 3100, 0.058, 1.3);
  }

  public playSauceBrush(): void {
    // Tiếng phết sốt bóng / rắc gia vị dịu tay
    this.playSweptNoiseBurst(0.2, 1100, 1750, 0.042, 2.0);
  }

  public playDeepFryCrackle(): void {
    // 3. Tiếng bọt dầu sôi giòn lách tách ở Trạm 3
    this.playSweptNoiseBurst(0.42, 2800, 3900, 0.062, 1.5);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playSweptNoiseBurst(0.18, 3400, 4200, 0.04, 2.2);
    }, 110);
  }

  public playIceClink(): void {
    // 4. Tiếng đá viên chạm thành ly lanh canh
    this.playTapPlop(1220);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1540);
    }, 55);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1880);
    }, 115);
  }

  public playCupSealClack(): void {
    // 5. Tiếng "cạch" cơ học khi kéo cần dập nắp ly
    this.playSweptNoiseBurst(0.09, 980, 620, 0.09, 1.6);
    this.playTapPlop(230);
  }

  public playDoorChime(): void {
    // 6. Tiếng chuông gỗ gọi món ấm áp khi khách vén rèm bước vào quán
    if (!this.canPlaySfx() || !this.ctx) return;
    const notes = [523.25, 659.25];
    notes.forEach((f, idx) => {
      setTimeout(() => {
        if (!this.canPlaySfx() || !this.ctx) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.0005, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.055 * this.sfxVolume01), now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.34);
      }, idx * 90);
    });
  }

  public playGoldenDing(): void {
    if (!this.canPlaySfx()) return;
    this.playTapPlop(880);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1174.66);
    }, 65);
  }

  public playCoinChime(isCombo = false): void {
    // 7. Tiếng đồng xu ngân vang khi thu tiền + tiền Tip
    if (!this.canPlaySfx()) return;
    const freqs = isCombo ? [587.33, 783.99, 987.77, 1174.66] : [659.25, 880.0, 1046.5];
    freqs.forEach((f, idx) => {
      setTimeout(() => {
        if (this.canPlaySfx()) this.playTapPlop(f);
      }, idx * 65);
    });
  }

  private playSweptNoiseBurst(
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    qVal: number
  ): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * durationSec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + durationSec);
    filter.Q.value = qVal;

    const scaledPeak = Math.max(0.001, peakGain * this.sfxVolume01);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.exponentialRampToValueAtTime(scaledPeak, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }
}

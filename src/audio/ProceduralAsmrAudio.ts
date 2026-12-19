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
  private storm = false;
  private fanTimer = 0;
  private rainGain: GainNode | null = null;
  private cachedNoiseBuf: AudioBuffer | null = null;
  private isPausedByVisibility = false;
  private lofiTimer: number | null = null;
  private chordStep = 0;
  private radioChannel: 'rain_night' | 'old_street' | 'acoustic_wood' = 'rain_night';
  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.suspendForBackground();
    } else {
      this.resumeFromBackground();
    }
  };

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
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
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

  public setRadioChannel(channel: 'rain_night' | 'old_street' | 'acoustic_wood'): void {
    this.radioChannel = channel;
    this.chordStep = 0;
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
    const targetGain = active ? (this.storm ? 0.047 : 0.025) * this.ambienceVolume01 : 0;
    this.rainGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.45);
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

  public dispose(): void {
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (this.lofiTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.rainGain = null;
    this.cachedNoiseBuf = null;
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
    gain.gain.value = this.enabled && this.ambienceEnabled ? (this.storm ? 0.047 : 0.025) * this.ambienceVolume01 : 0;

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
    this.rainGain = gain;
  }

  private startLofiLoop(): void {
    if (typeof window === 'undefined' || this.lofiTimer !== null) return;
    const channelChords: Record<'rain_night' | 'old_street' | 'acoustic_wood', readonly (readonly number[])[]> = {
      rain_night: [
        [174.61, 220.0, 261.63, 329.63],
        [164.81, 196.0, 246.94, 293.66],
        [146.83, 174.61, 220.0, 261.63],
        [130.81, 164.81, 196.0, 246.94]
      ],
      old_street: [
        [130.81, 164.81, 196.0, 246.94, 293.66],
        [110.0, 138.59, 164.81, 196.0],
        [146.83, 174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 329.63]
      ],
      acoustic_wood: [
        [196.0, 246.94, 293.66, 392.0],
        [164.81, 196.0, 246.94, 329.63],
        [130.81, 164.81, 196.0, 261.63],
        [146.83, 185.0, 220.0, 293.66]
      ]
    };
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
      const chords = channelChords[this.radioChannel];
      const notes = chords[this.chordStep % chords.length]!;
      const isPluck = this.radioChannel === 'acoustic_wood';
      this.chordStep += 1;
      const now = this.ctx.currentTime;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = isPluck ? 1400 : 920;
      lp.connect(this.ctx.destination);

      const peakChordGain = Math.max(0.0002, (isPluck ? 0.014 : 0.011) * this.ambienceVolume01);
      for (let idx = 0; idx < notes.length; idx++) {
        const freq = notes[idx]!;
        const startAt = now + idx * (isPluck ? 0.16 : 0.045);
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = isPluck ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, startAt);
        overtone.type = isPluck ? 'sine' : 'triangle';
        overtone.frequency.setValueAtTime(freq * 2, startAt);

        const overGain = this.ctx.createGain();
        overGain.gain.setValueAtTime(isPluck ? 0.18 : 0.14, startAt);

        const noteDecay = isPluck ? 0.95 : 2.55;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(peakChordGain, startAt + (isPluck ? 0.025 : 0.14));
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + noteDecay);

        osc.connect(gain);
        overtone.connect(overGain);
        overGain.connect(gain);
        gain.connect(lp);
        osc.start(startAt);
        overtone.start(startAt);
        osc.stop(startAt + noteDecay + 0.08);
        overtone.stop(startAt + noteDecay + 0.08);
      }

      // Nốt giai điệu Lo-Fi ấm ngẫu hứng nhẹ ở nhịp giữa
      const melodyPool = [523.25, 587.33, 659.25, 783.99, 659.25, 440.0];
      const melFreq = melodyPool[this.chordStep % melodyPool.length]!;
      const melStart = now + 1.15;
      const melOsc = this.ctx.createOscillator();
      const melGain = this.ctx.createGain();
      melOsc.type = 'sine';
      melOsc.frequency.setValueAtTime(melFreq, melStart);
      melGain.gain.setValueAtTime(0.0001, melStart);
      melGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakChordGain * 0.72), melStart + 0.08);
      melGain.gain.exponentialRampToValueAtTime(0.0001, melStart + 1.25);
      melOsc.connect(melGain);
      melGain.connect(lp);
      melOsc.start(melStart);
      melOsc.stop(melStart + 1.3);
    }, 3100);
  }

  private connectOutput(node: AudioNode, pan = 0): void {
    if (!this.ctx) return;
    if (Math.abs(pan) > 0.02 && typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      node.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      node.connect(this.ctx.destination);
    }
  }

  private ensureCachedNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.cachedNoiseBuf) {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * 1.2));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.cachedNoiseBuf = buf;
    }
    return this.cachedNoiseBuf;
  }

  public setWeather(storm: boolean): void {
    if (this.storm === storm) return;
    this.storm = storm;
    this.syncAmbienceGain();
  }

  public tickFan(dt: number, pan: number): void {
    this.fanTimer -= dt;
    if (this.fanTimer > 0 || !this.ambienceEnabled) return;
    this.fanTimer = 0.88 + Math.random() * 0.14;
    if (this.ambienceVolume01 > 0) this.playSweptNoiseBurst(1.08, 155, 122, 0.019 * this.ambienceVolume01, 4, pan);
  }

  public playChairSlide(pan: number): void {
    this.playSweptNoiseBurst(0.29, 380 + Math.random() * 100, 145, 0.038, 3.4, pan);
  }

  public playBowlClink(pan: number): void {
    const tone = 1180 + Math.random() * 90;
    this.playTapPlop(tone, pan, 0.022);
    this.playTapPlop(tone * 1.7, pan, 0.009);
    this.playSweptNoiseBurst(0.085, 480, 170, 0.028, 1.6, pan);
  }

  public playTapPlop(pitch = 420, pan = 0, volume = 0.04): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.45, now + 0.08);
    gain.gain.setValueAtTime(Math.max(0.001, volume * this.sfxVolume01), now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.1);
    osc.connect(gain);
    this.connectOutput(gain, pan);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playBrothPour(pan = 0): void {
    // 1. Tiếng múc & rót nước hầm đa lớp + 3 tiếng ục giọt nước cộng hưởng (có định vị không gian 3D)
    this.playSweptNoiseBurst(0.45, 340, 760, 0.068, 1.8, pan);
    [290, 380, 460].forEach((f, idx) => {
      setTimeout(() => {
        if (this.canPlaySfx()) this.playTapPlop(f, pan);
      }, idx * 95);
    });
  }

  public playCharcoalSizzle(pan = 0): void {
    // 2. Tiếng xèo xèo biến thiên + nổ lách tách mỡ li ti trên vỉ than hồng
    this.playSweptNoiseBurst(0.38, 2000, 3300, 0.058, 1.3, pan);
    [85, 190].forEach((delay) => {
      setTimeout(() => {
        if (this.canPlaySfx()) this.playSweptNoiseBurst(0.06, 3600, 4800, 0.032, 2.5, pan);
      }, delay);
    });
  }

  public playSauceBrush(pan = 0): void {
    this.playSweptNoiseBurst(0.22, 1100, 1850, 0.044, 2.0, pan);
  }

  public playDeepFryCrackle(pan = 0): void {
    // 3. Tiếng nhúng ngập dầu trầm + chùm bọt dầu sôi giòn 180°C
    this.playSweptNoiseBurst(0.18, 420, 920, 0.05, 1.4, pan);
    this.playSweptNoiseBurst(0.44, 2800, 4400, 0.064, 1.5, pan);
    [100, 210].forEach((delay) => {
      setTimeout(() => {
        if (this.canPlaySfx()) this.playSweptNoiseBurst(0.14, 3400, 4900, 0.04, 2.2, pan);
      }, delay);
    });
  }

  public playFootstep(pan = 0): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.045);
    gain.gain.setValueAtTime(Math.max(0.0006, 0.018 * this.sfxVolume01), now);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.05);
    osc.connect(gain);
    this.connectOutput(gain, pan);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playTableClean(pan = 0): void {
    this.playSweptNoiseBurst(0.16, 1500, 2400, 0.042, 2.2, pan);
    this.playTapPlop(740, pan);
  }

  public playCatPurr(pan = 0): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(690, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.28);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, 0.042 * this.sfxVolume01), now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.30);
    osc.connect(gain);
    this.connectOutput(gain, pan);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playIceClink(pan = 0): void {
    // 4. Tiếng đá viên chạm thành ly lanh canh
    this.playTapPlop(1220, pan);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1540, pan);
    }, 55);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1880, pan);
    }, 115);
  }

  public playCupSealClack(pan = 0): void {
    // 5. Tiếng "cạch" cơ học khi kéo cần dập nắp ly
    this.playSweptNoiseBurst(0.09, 980, 620, 0.09, 1.6, pan);
    this.playTapPlop(230, pan);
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

  public playGoldenDing(pan = 0): void {
    if (!this.canPlaySfx()) return;
    this.playTapPlop(880, pan);
    setTimeout(() => {
      if (this.canPlaySfx()) this.playTapPlop(1174.66, pan);
    }, 65);
  }

  public playGuitarSerenade(pan = 0): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const notes = [196.0, 246.94, 293.66, 392.0, 493.88, 392.0];
    const now = this.ctx.currentTime;
    const peak = Math.max(0.001, 0.032 * this.sfxVolume01);
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const startAt = now + idx * 0.18;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(peak, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.15);
      osc.connect(gain);
      this.connectOutput(gain, pan);
      osc.start(startAt);
      osc.stop(startAt + 1.2);
    });
  }

  public playCoinChime(isCombo = false, pan = 0): void {
    // 7. Tiếng đồng xu ngân vang khi thu tiền + tiền Tip
    if (!this.canPlaySfx()) return;
    const freqs = isCombo ? [659.25, 987.77] : [783.99];
    freqs.forEach((f, idx) => {
      setTimeout(() => {
        if (this.canPlaySfx()) this.playTapPlop(f, pan, 0.022);
      }, idx * 65);
    });
  }

  public playDistantThunder(pan = 0): void {
    // Tiếng sấm rền xa dịu trong cơn mưa rào 22:00 (tôn trọng âm lượng Mưa & Lo-Fi)
    if (
      !this.enabled ||
      !this.ambienceEnabled ||
      this.ambienceVolume01 <= 0.01 ||
      this.isPausedByVisibility ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const buf = this.ensureCachedNoiseBuffer();
    if (!buf) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(145, now);
    lp.frequency.exponentialRampToValueAtTime(48, now + 1.8);

    const gain = this.ctx.createGain();
    const peak = Math.max(0.001, 0.052 * this.ambienceVolume01);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.16);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 1.85);

    src.connect(lp);
    lp.connect(gain);
    this.connectOutput(gain, pan);
    src.start(now);
    src.stop(now + 1.9);
  }

  public playPassingScooter(direction: 1 | -1): void {
    // Tiếng xe máy chạy lướt xa ngoài hẻm mưa có hiệu ứng Doppler + lia trái/phải đồng bộ ánh đèn pha!
    if (
      !this.enabled ||
      !this.ambienceEnabled ||
      this.ambienceVolume01 <= 0.01 ||
      this.isPausedByVisibility ||
      !this.ctx ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(132, now + 0.75);
    osc.frequency.exponentialRampToValueAtTime(84, now + 2.0);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240, now);

    const gain = this.ctx.createGain();
    const peak = Math.max(0.0004, 0.012 * this.ambienceVolume01);
    gain.gain.setValueAtTime(0.0002, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.85);
    gain.gain.exponentialRampToValueAtTime(0.0002, now + 2.05);

    osc.connect(lp);
    lp.connect(gain);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.setValueAtTime(direction > 0 ? -0.82 : 0.82, now);
      panner.pan.linearRampToValueAtTime(direction > 0 ? 0.82 : -0.82, now + 2.0);
      gain.connect(panner);
      panner.connect(this.ctx.destination);
    } else {
      gain.connect(this.ctx.destination);
    }
    osc.start(now);
    osc.stop(now + 2.1);
  }

  private playSweptNoiseBurst(
    durationSec: number,
    startFreq: number,
    endFreq: number,
    peakGain: number,
    qVal: number,
    pan = 0
  ): void {
    if (!this.canPlaySfx() || !this.ctx) return;
    const buf = this.ensureCachedNoiseBuffer();
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const maxOffset = Math.max(0, buf.duration - durationSec - 0.05);
    const startOffset = Math.random() * maxOffset;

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
    this.connectOutput(gain, pan);
    src.start(now, startOffset, durationSec + 0.02);
  }
}

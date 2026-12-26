/**
 * Studio-balanced Web Audio sound-design engine (zero assets, fully synthesized).
 * Tuned specifically for both phone speakers and desktop speakers:
 * - Warm mid-bass punch (120–380Hz) so fireworks & thumps are clearly felt on phones.
 * - Open top end (up to 9.5kHz) so chimes, melodies, and foil crackles feel crisp.
 * - Makeup gain + DynamicsCompressor limiter keeps output loud & punchy with zero clipping.
 * - Stereo convolution reverb (~1.7s) gives real night-sky depth.
 */

const STORAGE_KEY = 'newyear-sound-enabled';
const BASE_VOLUME = 1.0;

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  duration: number;
  gain?: number;
  delay?: number;
  attack?: number;
  pan?: number;
  reverb?: number;
}

interface NoiseOptions {
  duration: number;
  gain?: number;
  delay?: number;
  filter?: BiquadFilterType;
  freqStart: number;
  freqEnd?: number;
  q?: number;
  attack?: number;
  pan?: number;
  reverb?: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  private enabled = true;
  private activated = false;
  private lastClickAt = 0;
  private lastScratchAt = 0;
  private lastLaunchAt = 0;
  private lastBurstAt = 0;
  private activeBursts = 0;
  private customMelody: HTMLAudioElement | null = null;
  private customMelodyAvailable: boolean | null = null;

  constructor() {
    if (typeof window === 'undefined') return;

    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '0') {
        this.enabled = false;
      }
    } catch {
      // Private mode — keep sound enabled by default.
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = () => {
    const ctx = this.ctx;
    if (!ctx) return;
    if (document.hidden) {
      void ctx.suspend().catch(() => undefined);
    } else if (this.enabled && this.activated) {
      void ctx.resume().catch(() => undefined);
    }
  };

  isEnabled(): boolean {
    return this.enabled;
  }

  private createReverbImpulse(ctx: AudioContext): AudioBuffer {
    const seconds = 1.7;
    const length = Math.floor(ctx.sampleRate * seconds);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.min(1, i / (ctx.sampleRate * 0.014)) * Math.pow(1 - t, 2.55);
        const raw = Math.random() * 2 - 1;
        lp = lp * 0.62 + raw * 0.38;
        data[i] = lp * env;
      }
    }
    return impulse;
  }

  unlock(): void {
    this.activated = true;
    if (!this.enabled) return;

    // Prime optional real recorded melody file (/audio/melody.mp3) if user adds one
    if (this.customMelodyAvailable === null && typeof Audio !== 'undefined') {
      this.customMelodyAvailable = false;
      const audio = new Audio('/audio/melody.mp3');
      audio.preload = 'auto';
      audio.addEventListener('canplaythrough', () => {
        this.customMelody = audio;
        this.customMelodyAvailable = true;
      }, { once: true });
      audio.load();
    }

    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !document.hidden) {
        void this.ctx.resume().catch(() => undefined);
      }
      return;
    }

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    try {
      const ctx = new Ctor();

      const master = ctx.createGain();
      master.gain.value = BASE_VOLUME;

      // Makeup drive so melodies & fireworks come through loud and full on phone speakers
      const makeup = ctx.createGain();
      makeup.gain.value = 1.65;

      // Open high-end warmth roll-off (preserves sparkle & crispness)
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 9500;
      warm.Q.value = 0.35;

      // Punchy mid-bass warmth audible even on tiny phone speakers
      const bodyBoost = ctx.createBiquadFilter();
      bodyBoost.type = 'lowshelf';
      bodyBoost.frequency.value = 180;
      bodyBoost.gain.value = 3.5;

      // Clean limiter prevents clipping on layered fireworks
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -6;
      compressor.knee.value = 8;
      compressor.ratio.value = 8;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;

      master.connect(makeup);
      makeup.connect(warm);
      warm.connect(bodyBoost);
      bodyBoost.connect(compressor);
      compressor.connect(ctx.destination);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.38;

      const convolver = ctx.createConvolver();
      convolver.buffer = this.createReverbImpulse(ctx);

      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = 4200;

      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.58;

      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(reverbReturn);
      reverbReturn.connect(compressor);

      // 1.5s reusable white-noise buffer
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.master = master;
      this.reverbSend = reverbSend;
      this.noise = buffer;

      // Synchronously prime AudioContext inside the user gesture (iOS Safari / mobile Chrome)
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, 22050);
      silent.connect(ctx.destination);
      silent.start(0);

      if (ctx.state === 'suspended' && !document.hidden) {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // Audio unsupported or blocked.
    }
  }

  setEnabled(next: boolean): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage errors.
    }

    if (next) {
      this.enabled = true;
      this.unlock();
      const ctx = this.ctx;
      if (ctx && this.master) {
        this.master.gain.cancelScheduledValues(ctx.currentTime);
        this.master.gain.setTargetAtTime(BASE_VOLUME, ctx.currentTime, 0.015);
      }
      this.playClick();
    } else {
      const ctx = this.ctx;
      if (ctx && this.master) {
        const now = ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.0001, now, 0.02);
      }
      this.enabled = false;
    }
  }

  private ready(): AudioContext | null {
    if (!this.enabled || !this.activated) return null;
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise) return null;
    if (ctx.state === 'closed' || document.hidden) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    return ctx;
  }

  private route(node: AudioNode, ctx: AudioContext, pan: number, reverbAmount: number): AudioNode[] {
    const cleanup: AudioNode[] = [];
    let output: AudioNode = node;

    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      node.connect(panner);
      output = panner;
      cleanup.push(panner);
    }

    if (this.master) {
      output.connect(this.master);
    }

    if (reverbAmount > 0 && this.reverbSend) {
      const sendGain = ctx.createGain();
      sendGain.gain.value = clamp(reverbAmount, 0, 1.35);
      output.connect(sendGain);
      sendGain.connect(this.reverbSend);
      cleanup.push(sendGain);
    }

    return cleanup;
  }

  private tone(options: ToneOptions): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;

    const t0 = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.02, options.duration);
    const attack = Math.min(options.attack ?? 0.008, duration * 0.5);
    const peak = Math.max(0.0002, options.gain ?? 0.12);

    const osc = ctx.createOscillator();
    osc.type = options.type ?? 'sine';
    osc.frequency.setValueAtTime(Math.max(20, options.freq), t0);
    if (options.endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), t0 + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    osc.connect(gain);
    const extras = this.route(gain, ctx, options.pan ?? 0, options.reverb ?? 0.24);

    osc.start(t0);
    osc.stop(t0 + duration + 0.06);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
        extras.forEach((n) => n.disconnect());
      } catch {
        // Already disconnected.
      }
    };
  }

  private noiseBurst(options: NoiseOptions): void {
    const ctx = this.ready();
    if (!ctx || !this.master || !this.noise) return;

    const t0 = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.015, options.duration);
    const attack = Math.min(options.attack ?? 0.008, duration * 0.6);
    const peak = Math.max(0.0002, options.gain ?? 0.1);

    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = options.filter ?? 'lowpass';
    filter.Q.value = options.q ?? 0.7;
    filter.frequency.setValueAtTime(Math.max(30, options.freqStart), t0);
    if (options.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, options.freqEnd), t0 + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    source.connect(filter);
    filter.connect(gain);
    const extras = this.route(gain, ctx, options.pan ?? 0, options.reverb ?? 0.28);

    source.start(t0, Math.random() * 0.6);
    source.stop(t0 + duration + 0.06);
    source.onended = () => {
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
        extras.forEach((n) => n.disconnect());
      } catch {
        // Already disconnected.
      }
    };
  }

  /** Rich music-box / celesta note with warm 2x and gentle 3x harmonics. */
  private celesta(freq: number, duration: number, gain: number, delay = 0, pan = 0): void {
    this.tone({ freq, type: 'sine', duration, gain, delay, attack: 0.01, pan, reverb: 0.65 });
    this.tone({ freq: freq * 2, type: 'triangle', duration: duration * 0.55, gain: gain * 0.28, delay, attack: 0.008, pan, reverb: 0.72 });
    this.tone({ freq: freq * 3, type: 'sine', duration: duration * 0.28, gain: gain * 0.09, delay, attack: 0.006, pan, reverb: 0.78 });
  }

  /** Lush warm string/pad swell. */
  private warmPad(freqs: number[], duration = 2.1, gain = 0.075, delay = 0): void {
    freqs.forEach((freq, i) => {
      const pan = (i - (freqs.length - 1) / 2) * 0.24;
      this.tone({
        freq,
        type: 'triangle',
        duration,
        gain: gain * (i === 0 ? 1.15 : 0.78),
        delay: delay + i * 0.025,
        attack: 0.16,
        pan,
        reverb: 0.74,
      });
    });
  }

  /** Crisp, audible UI tap. */
  playClick(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastClickAt < 45) return;
    this.lastClickAt = now;
    this.noiseBurst({
      duration: 0.024,
      gain: 0.09,
      filter: 'bandpass',
      freqStart: 1450,
      q: 1.3,
      attack: 0.002,
      reverb: 0.1,
    });
    this.tone({ freq: 240, endFreq: 130, type: 'sine', duration: 0.05, gain: 0.085, attack: 0.002, reverb: 0.05 });
  }

  /** Soft metallic foil scratch sound for the fortune card. */
  playScratch(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastScratchAt < 42) return;
    this.lastScratchAt = now;
    this.noiseBurst({
      duration: 0.036,
      gain: 0.065,
      filter: 'bandpass',
      freqStart: 2400 + Math.random() * 1400,
      q: 1.8,
      attack: 0.004,
      reverb: 0.12,
    });
  }

  playNav(): void {
    this.playClick();
  }

  playChip(): void {
    if (!this.enabled) return;
    this.celesta(659.25, 0.24, 0.09, 0, 0);
  }

  playShuffle(): void {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this.celesta(f, 0.28, 0.09, i * 0.055, (i - 1) * 0.2);
    });
  }

  playToggleOn(): void {
    this.playClick();
  }

  playToggleOff(): void {
    // Silent mute
  }

  /** Lush, loud-and-proud ~1.95s New Year opening melody (uses /audio/melody.mp3 if provided). */
  playOpeningMelody(): void {
    if (!this.enabled) return;

    if (this.customMelody && this.customMelodyAvailable) {
      try {
        this.customMelody.currentTime = 0;
        this.customMelody.volume = 0.92;
        void this.customMelody.play().catch(() => undefined);
        return;
      } catch {
        // Fall through to synthesized melody
      }
    }

    // Warm grounding chord underneath the whole phrase
    this.warmPad([130.81, 196.0, 261.63], 2.35, 0.068, 0);

    // Classic joyous midnight motif in C major
    const motif: { f: number; t: number; d: number; g: number }[] = [
      { f: 392.0, t: 0.03, d: 0.38, g: 0.14 },  // G4
      { f: 523.25, t: 0.26, d: 0.48, g: 0.17 }, // C5
      { f: 523.25, t: 0.54, d: 0.32, g: 0.14 }, // C5
      { f: 659.25, t: 0.76, d: 0.48, g: 0.17 }, // E5
      { f: 587.33, t: 1.02, d: 0.34, g: 0.15 }, // D5
      { f: 523.25, t: 1.22, d: 0.34, g: 0.15 }, // C5
      { f: 659.25, t: 1.44, d: 0.4, g: 0.17 },  // E5
      { f: 783.99, t: 1.66, d: 0.92, g: 0.2 },  // G5 (big glowing final note)
    ];

    motif.forEach(({ f, t, d, g }, i) => {
      const pan = (i - 3.5) * 0.11;
      this.celesta(f, d, g, t, pan);
    });

    // Big warm resolving swell right under the final G5 before fireworks explode!
    this.warmPad([196.0, 261.63, 329.63, 523.25], 1.25, 0.075, 1.56);
  }

  playWhoosh(): void {
    if (!this.enabled) return;
    this.noiseBurst({
      duration: 0.65,
      gain: 0.12,
      filter: 'bandpass',
      freqStart: 280,
      freqEnd: 1150,
      q: 0.65,
      attack: 0.16,
      reverb: 0.62,
    });
  }

  /** Joyous bright chord when copying, downloading, or revealing a fortune. */
  playSuccess(): void {
    if (!this.enabled) return;
    this.celesta(523.25, 0.48, 0.12, 0, -0.18);
    this.celesta(659.25, 0.52, 0.12, 0.06, 0);
    this.celesta(783.99, 0.62, 0.13, 0.12, 0.18);
    this.celesta(1046.5, 0.78, 0.11, 0.19, 0);
  }

  playShare(): void {
    this.playSuccess();
  }

  playCelebration(): void {
    if (!this.enabled) return;
    this.warmPad([130.81, 196.0, 261.63, 329.63], 1.9, 0.08, 0);
    this.celesta(523.25, 0.6, 0.13, 0.05, -0.2);
    this.celesta(783.99, 0.68, 0.13, 0.14, 0.2);
    this.celesta(1046.5, 0.85, 0.14, 0.24, 0);
  }

  /** --- Loud, Punchy Phone-Friendly Fireworks ------------------------------ */

  /** Hollow mortar tube kick + smooth rising rush. */
  playFireworkLaunch(pan = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastLaunchAt < 105) return;
    this.lastLaunchAt = now;

    const p = clamp(pan, -0.85, 0.85);
    this.tone({
      freq: 210 + Math.random() * 25,
      endFreq: 72,
      type: 'sine',
      duration: 0.2,
      gain: 0.24,
      attack: 0.004,
      pan: p,
      reverb: 0.5,
    });
    this.noiseBurst({
      duration: 0.62,
      gain: 0.085,
      filter: 'bandpass',
      freqStart: 320 + Math.random() * 80,
      freqEnd: 1350 + Math.random() * 260,
      q: 0.75,
      attack: 0.14,
      pan: p,
      reverb: 0.48,
    });
  }

  /** Full-bodied boom audible on BOTH phone speakers and subwoofers + crisp crackle. */
  playFireworkBurst(intensity = 1, pan = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastBurstAt < 60) return;
    if (this.activeBursts >= 6) return;
    this.lastBurstAt = now;

    const ctx = this.ready();
    if (!ctx || !this.master) return;

    this.activeBursts += 1;
    window.setTimeout(() => {
      this.activeBursts = Math.max(0, this.activeBursts - 1);
    }, 950);

    const power = clamp(intensity, 0.55, 1.35);
    const base = 155 + Math.random() * 35;
    const p = clamp(pan, -0.85, 0.85);

    // 1. Mid-bass punch (cuts right through tiny phone speakers!)
    this.tone({
      freq: base,
      endFreq: 48 + Math.random() * 10,
      type: 'sine',
      duration: 0.58,
      gain: 0.42 * power,
      attack: 0.004,
      pan: p * 0.45,
      reverb: 0.72,
    });

    // 2. Crisp air snap / blast crack
    this.noiseBurst({
      duration: 0.68,
      gain: 0.28 * power,
      filter: 'lowpass',
      freqStart: 2400,
      freqEnd: 260,
      q: 0.55,
      attack: 0.003,
      pan: p * 0.65,
      reverb: 0.85,
    });

    // 3. Distant rolling thunder tail
    this.noiseBurst({
      duration: 1.05,
      gain: 0.1 * power,
      filter: 'lowpass',
      freqStart: 480,
      freqEnd: 110,
      q: 0.45,
      attack: 0.08,
      delay: 0.06,
      pan: -p * 0.35,
      reverb: 0.95,
    });

    // 4. Sparkling stereo crackle pops
    const pops = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < pops; i++) {
      this.noiseBurst({
        duration: 0.022 + Math.random() * 0.036,
        gain: (0.048 + Math.random() * 0.042) * power,
        filter: 'bandpass',
        freqStart: 1200 + Math.random() * 2800,
        q: 1.65,
        attack: 0.002,
        delay: 0.08 + Math.random() * 0.52,
        pan: clamp(p + (Math.random() - 0.5) * 1.15, -0.92, 0.92),
        reverb: 0.52,
      });
    }
  }
}

export const sound = new SoundEngine();

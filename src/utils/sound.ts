/**
 * Lightweight Web Audio sound-effect engine (zero assets, fully synthesized).
 * - Lazily creates an AudioContext on the first user gesture (autoplay-safe).
 * - No-ops when muted or before audio is unlocked.
 * - Stereo-panned fireworks, a subtle stereo echo tail, and custom intro cues.
 * - Persists the mute preference in localStorage.
 */

const STORAGE_KEY = 'newyear-sound-enabled';
const BASE_VOLUME = 0.62;

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  duration: number;
  gain?: number;
  delay?: number;
  attack?: number;
  pan?: number;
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
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  private enabled = true;
  /** True only after a real user gesture has tried to start audio. */
  private activated = false;
  private lastClickAt = 0;
  private lastLaunchAt = 0;
  private lastBurstAt = 0;
  private activeBursts = 0;

  constructor() {
    if (typeof window === 'undefined') return;

    try {
      if (window.localStorage.getItem(STORAGE_KEY) === '0') {
        this.enabled = false;
      }
    } catch {
      // Storage can be unavailable in private mode — keep sound on by default.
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

  /** Call from a user gesture (pointerdown/keydown/click) to unlock audio playback. */
  unlock(): void {
    this.activated = true;
    if (!this.enabled) return;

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

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -17;
      compressor.knee.value = 22;
      compressor.ratio.value = 5.5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.24;

      master.connect(compressor);
      compressor.connect(ctx.destination);

      // Subtle stereo echo tail: gives chimes & crackle a little night-air space.
      const send = ctx.createGain();
      send.gain.value = 0.16;
      master.connect(send);

      const makeEchoLine = (time: number, pan: number, feedbackAmount: number) => {
        const delay = ctx.createDelay(1);
        delay.delayTime.value = time;
        const damp = ctx.createBiquadFilter();
        damp.type = 'lowpass';
        damp.frequency.value = 3600;
        const feedback = ctx.createGain();
        feedback.gain.value = feedbackAmount;

        send.connect(delay);
        delay.connect(damp);
        damp.connect(feedback);
        feedback.connect(delay);

        if (typeof ctx.createStereoPanner === 'function') {
          const panner = ctx.createStereoPanner();
          panner.pan.value = pan;
          damp.connect(panner);
          panner.connect(compressor);
        } else {
          damp.connect(compressor);
        }
      };
      makeEchoLine(0.17, -0.55, 0.26);
      makeEchoLine(0.26, 0.55, 0.22);

      // 1.5s white-noise buffer reused by every noise-based effect.
      const length = Math.floor(ctx.sampleRate * 1.5);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.ctx = ctx;
      this.master = master;
      this.noise = buffer;

      if (ctx.state === 'suspended' && !document.hidden) {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // Audio unsupported or blocked — silently disable effects.
    }
  }

  setEnabled(next: boolean): void {
    this.enabled = next;

    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage failures.
    }

    if (next) {
      this.unlock();
      const ctx = this.ctx;
      if (ctx && this.master) {
        this.master.gain.cancelScheduledValues(ctx.currentTime);
        this.master.gain.setTargetAtTime(BASE_VOLUME, ctx.currentTime, 0.02);
      }
      if (ctx && ctx.state !== 'running') {
        void ctx
          .resume()
          .then(() => {
            if (this.enabled) this.playToggleOn();
          })
          .catch(() => undefined);
      } else {
        this.playToggleOn();
      }
    } else if (this.ctx && this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(0.0001, now, 0.025);
    }
  }

  /**
   * Returns an audio context ready for scheduling, or null if muted / not yet unlocked.
   * Allowing a still-resuming context means the very first tap's cue isn't dropped
   * while the browser finishes unlocking audio.
   */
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

  private tone(options: ToneOptions): void {
    const ctx = this.ready();
    if (!ctx || !this.master) return;

    const t0 = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.02, options.duration);
    const attack = Math.min(options.attack ?? 0.008, duration * 0.5);
    const peak = Math.max(0.0002, options.gain ?? 0.06);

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
    let tail: AudioNode = gain;
    const pan = options.pan ?? 0;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      gain.connect(panner);
      panner.connect(this.master);
      tail = panner;
    } else {
      gain.connect(this.master);
    }

    osc.start(t0);
    osc.stop(t0 + duration + 0.04);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
        if (tail !== gain) tail.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  private noiseBurst(options: NoiseOptions): void {
    const ctx = this.ready();
    if (!ctx || !this.master || !this.noise) return;

    const t0 = ctx.currentTime + (options.delay ?? 0);
    const duration = Math.max(0.02, options.duration);
    const attack = Math.min(options.attack ?? 0.01, duration * 0.6);
    const peak = Math.max(0.0002, options.gain ?? 0.06);

    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = options.filter ?? 'bandpass';
    filter.Q.value = options.q ?? 0.9;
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
    let tail: AudioNode = gain;
    const pan = options.pan ?? 0;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      gain.connect(panner);
      panner.connect(this.master);
      tail = panner;
    } else {
      gain.connect(this.master);
    }

    source.start(t0, Math.random() * 0.6);
    source.stop(t0 + duration + 0.05);
    source.onended = () => {
      try {
        source.disconnect();
        filter.disconnect();
        gain.disconnect();
        if (tail !== gain) tail.disconnect();
      } catch {
        // Already disconnected.
      }
    };
  }

  /** Soft UI click for navigation and primary buttons. */
  playClick(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastClickAt < 40) return;
    this.lastClickAt = now;
    this.tone({ freq: 760, endFreq: 520, type: 'triangle', duration: 0.08, gain: 0.048, attack: 0.004 });
    this.noiseBurst({
      duration: 0.035,
      gain: 0.012,
      filter: 'highpass',
      freqStart: 1800,
      q: 0.7,
      attack: 0.002,
    });
  }

  /** Little marimba-like blip for wish suggestions. */
  playChip(): void {
    if (!this.enabled) return;
    this.tone({ freq: 880, type: 'sine', duration: 0.16, gain: 0.055, attack: 0.006 });
    this.tone({ freq: 1318.5, type: 'sine', duration: 0.22, gain: 0.042, delay: 0.055, attack: 0.006 });
    this.tone({ freq: 440, type: 'triangle', duration: 0.13, gain: 0.022, attack: 0.004 });
  }

  /** Rising three-note chime when sound is switched on. */
  playToggleOn(): void {
    if (!this.enabled) return;
    this.tone({ freq: 587.33, type: 'sine', duration: 0.2, gain: 0.06, attack: 0.006 });
    this.tone({ freq: 880, type: 'sine', duration: 0.3, gain: 0.052, delay: 0.07, attack: 0.006 });
    this.tone({ freq: 1174.66, type: 'triangle', duration: 0.32, gain: 0.038, delay: 0.13, attack: 0.006 });
    this.tone({ freq: 1760, type: 'sine', duration: 0.28, gain: 0.016, delay: 0.14, attack: 0.01 });
  }

  /** Airy layered sweep for the intro curtain lifting. */
  playWhoosh(): void {
    if (!this.enabled) return;
    this.noiseBurst({
      duration: 0.7,
      gain: 0.055,
      filter: 'bandpass',
      freqStart: 260,
      freqEnd: 2500,
      q: 0.85,
      attack: 0.22,
    });
    this.noiseBurst({
      duration: 0.46,
      gain: 0.02,
      filter: 'highpass',
      freqStart: 4600,
      q: 0.6,
      attack: 0.12,
      delay: 0.12,
    });
    this.tone({ freq: 280, endFreq: 880, type: 'sine', duration: 0.58, gain: 0.028, attack: 0.18 });
    this.tone({ freq: 140, endFreq: 420, type: 'triangle', duration: 0.55, gain: 0.02, attack: 0.16 });
  }

  /** --- Opening animation: 2026 → 2027 swap cues --------------------------- */

  /** Tiny rising "ready?" tick during the anticipation squash. */
  playDigitWindup(): void {
    if (!this.enabled) return;
    this.tone({ freq: 250, endFreq: 540, type: 'triangle', duration: 0.16, gain: 0.038, attack: 0.012 });
    this.noiseBurst({
      duration: 0.15,
      gain: 0.013,
      filter: 'bandpass',
      freqStart: 360,
      freqEnd: 1200,
      q: 1.4,
      attack: 0.03,
    });
  }

  /** Playful spring-zipping "boing" as the old 6 hops away. */
  playDigitOut(): void {
    if (!this.enabled) return;
    this.tone({ freq: 440, endFreq: 1040, type: 'triangle', duration: 0.3, gain: 0.055, attack: 0.004 });
    this.tone({ freq: 220, endFreq: 92, type: 'sine', duration: 0.34, gain: 0.065, delay: 0.08, attack: 0.005 });
    this.noiseBurst({
      duration: 0.38,
      gain: 0.038,
      filter: 'bandpass',
      freqStart: 500,
      freqEnd: 2500,
      q: 1.1,
      attack: 0.05,
    });
    this.tone({ freq: 660, endFreq: 990, type: 'sine', duration: 0.16, gain: 0.022, delay: 0.16, attack: 0.006 });
  }

  /** Descending whistle for the new 7 dropping in from above. */
  playDigitDrop(): void {
    if (!this.enabled) return;
    this.tone({ freq: 1480, endFreq: 520, type: 'sine', duration: 0.34, gain: 0.042, attack: 0.02 });
    this.tone({ freq: 740, endFreq: 260, type: 'triangle', duration: 0.3, gain: 0.02, delay: 0.03, attack: 0.02 });
    this.noiseBurst({
      duration: 0.34,
      gain: 0.032,
      filter: 'bandpass',
      freqStart: 2600,
      freqEnd: 650,
      q: 1.8,
      attack: 0.07,
    });
  }

  /** Warm thump + golden bell cascade at the exact moment the 7 lands. */
  playDigitLand(): void {
    if (!this.enabled) return;
    this.tone({ freq: 150, endFreq: 52, type: 'sine', duration: 0.34, gain: 0.17, attack: 0.004 });
    this.tone({ freq: 95, endFreq: 48, type: 'triangle', duration: 0.26, gain: 0.06, attack: 0.004 });
    this.noiseBurst({
      duration: 0.22,
      gain: 0.06,
      filter: 'lowpass',
      freqStart: 1400,
      freqEnd: 240,
      q: 0.7,
      attack: 0.003,
    });
    this.noiseBurst({
      duration: 0.5,
      gain: 0.028,
      filter: 'highpass',
      freqStart: 4800,
      q: 0.6,
      attack: 0.02,
      delay: 0.06,
    });

    const notes = [783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, index) => {
      const delay = 0.015 + index * 0.045;
      this.tone({ freq, type: 'triangle', duration: 0.5, gain: 0.055, delay, attack: 0.006 });
      this.tone({ freq: freq * 2, type: 'sine', duration: 0.34, gain: 0.02, delay, attack: 0.005 });
    });
    [2093, 2637, 3136].forEach((freq, index) => {
      this.tone({ freq, type: 'sine', duration: 0.4, gain: 0.015, delay: 0.24 + index * 0.055, attack: 0.01 });
    });
  }

  /** --- Celebration & sharing cues ----------------------------------------- */

  /** Ascending sparkle arpeggio for link copied / shared. */
  playSuccess(): void {
    if (!this.enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, index) => {
      const delay = index * 0.06;
      this.tone({ freq, type: 'triangle', duration: 0.4, gain: 0.055, delay, attack: 0.006 });
      this.tone({ freq: freq * 2, type: 'sine', duration: 0.28, gain: 0.022, delay, attack: 0.004 });
    });
    this.tone({ freq: 1567.98, type: 'sine', duration: 0.42, gain: 0.026, delay: 0.3, attack: 0.008 });
    this.noiseBurst({
      duration: 0.24,
      gain: 0.016,
      filter: 'bandpass',
      freqStart: 1400,
      freqEnd: 3600,
      q: 1.2,
      attack: 0.06,
      delay: 0.05,
    });
  }

  /** Share button: quick shuffle whoosh + bright chime chord. */
  playShare(): void {
    if (!this.enabled) return;
    this.noiseBurst({
      duration: 0.3,
      gain: 0.04,
      filter: 'bandpass',
      freqStart: 600,
      freqEnd: 2500,
      q: 0.8,
      attack: 0.06,
    });
    [659.25, 880, 1108.73, 1318.51].forEach((freq, index) => {
      const delay = 0.04 + index * 0.05;
      this.tone({ freq, type: 'triangle', duration: 0.32, gain: 0.05, delay, attack: 0.005 });
      this.tone({ freq: freq * 2, type: 'sine', duration: 0.24, gain: 0.018, delay, attack: 0.004 });
    });
  }

  /** Grand chime cascade for opening the greeting. */
  playCelebration(): void {
    if (!this.enabled) return;
    this.noiseBurst({
      duration: 0.75,
      gain: 0.055,
      filter: 'bandpass',
      freqStart: 300,
      freqEnd: 2000,
      q: 0.7,
      attack: 0.14,
    });
    this.noiseBurst({
      duration: 0.6,
      gain: 0.026,
      filter: 'highpass',
      freqStart: 4200,
      q: 0.6,
      attack: 0.08,
      delay: 0.1,
    });
    // Warm foundation chord
    this.tone({ freq: 130.81, type: 'triangle', duration: 1.0, gain: 0.035, attack: 0.05 });
    this.tone({ freq: 196, type: 'triangle', duration: 0.9, gain: 0.028, delay: 0.03, attack: 0.05 });

    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093];
    notes.forEach((freq, index) => {
      const delay = 0.05 + index * 0.07;
      this.tone({ freq, type: 'triangle', duration: 0.6, gain: 0.06, delay, attack: 0.008 });
      this.tone({ freq: freq * 2, type: 'sine', duration: 0.42, gain: 0.022, delay, attack: 0.006 });
    });
    [2637, 3136].forEach((freq, index) => {
      this.tone({ freq, type: 'sine', duration: 0.5, gain: 0.015, delay: 0.62 + index * 0.07, attack: 0.01 });
    });
  }

  /** --- Fireworks cues ----------------------------------------------------- */

  /** Rising whistle + airy hiss when a firework shell lifts off. */
  playFireworkLaunch(pan = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastLaunchAt < 100) return;
    this.lastLaunchAt = now;

    const p = clamp(pan, -0.85, 0.85);
    this.tone({
      freq: 520 + Math.random() * 140,
      endFreq: 1500 + Math.random() * 350,
      type: 'sine',
      duration: 0.6,
      gain: 0.03,
      attack: 0.1,
      pan: p,
    });
    this.tone({
      freq: 260 + Math.random() * 60,
      endFreq: 760 + Math.random() * 140,
      type: 'triangle',
      duration: 0.56,
      gain: 0.016,
      attack: 0.12,
      pan: p * 0.7,
    });
    this.noiseBurst({
      duration: 0.58,
      gain: 0.03,
      filter: 'bandpass',
      freqStart: 600,
      freqEnd: 2300,
      q: 1.5,
      attack: 0.18,
      pan: p,
    });
  }

  /** Deep pop + crackle + starry shimmer when a shell bursts. */
  playFireworkBurst(intensity = 1, pan = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastBurstAt < 85) return;
    if (this.activeBursts >= 4) return;
    this.lastBurstAt = now;

    const ctx = this.ready();
    if (!ctx || !this.master) return;

    this.activeBursts += 1;
    window.setTimeout(() => {
      this.activeBursts = Math.max(0, this.activeBursts - 1);
    }, 950);

    const power = Math.max(0.5, Math.min(1.25, intensity));
    const base = 128 + Math.random() * 50;
    const p = clamp(pan, -0.85, 0.85);

    // Low sub thump + boom body
    this.tone({
      freq: base,
      endFreq: 36 + Math.random() * 10,
      type: 'sine',
      duration: 0.48,
      gain: 0.22 * power,
      attack: 0.005,
      pan: p * 0.5,
    });
    this.tone({
      freq: base * 0.62,
      endFreq: 48,
      type: 'triangle',
      duration: 0.34,
      gain: 0.085 * power,
      attack: 0.004,
      pan: p,
    });

    // Broad crackle body
    this.noiseBurst({
      duration: 0.55,
      gain: 0.095 * power,
      filter: 'lowpass',
      freqStart: 2600,
      freqEnd: 420,
      q: 0.7,
      attack: 0.003,
      pan: p * 0.7,
    });
    this.noiseBurst({
      duration: 0.5,
      gain: 0.028 * power,
      filter: 'highpass',
      freqStart: 1900,
      q: 0.6,
      attack: 0.018,
      delay: 0.03,
      pan: -p * 0.4,
    });

    // Scattered crackling sparks across the stereo field
    const pops = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) {
      this.noiseBurst({
        duration: 0.05 + Math.random() * 0.05,
        gain: 0.022 + Math.random() * 0.022,
        filter: 'bandpass',
        freqStart: 1400 + Math.random() * 3000,
        q: 2.2,
        attack: 0.002,
        delay: 0.1 + Math.random() * 0.5,
        pan: clamp(p + (Math.random() - 0.5) * 0.9, -0.9, 0.9),
      });
    }

    // Airy glitter fizz tail
    this.noiseBurst({
      duration: 0.7,
      gain: 0.014 * power,
      filter: 'highpass',
      freqStart: 5600,
      q: 0.6,
      attack: 0.09,
      delay: 0.22,
      pan: p * 0.3,
    });

    // Starry shimmer tails
    if (Math.random() < 0.65) {
      this.tone({
        freq: 1760 + Math.random() * 900,
        type: 'sine',
        duration: 0.36,
        gain: 0.018,
        delay: 0.05,
        attack: 0.01,
        pan: clamp(p + 0.35, -0.9, 0.9),
      });
      this.tone({
        freq: 2349 + Math.random() * 1200,
        type: 'sine',
        duration: 0.3,
        gain: 0.013,
        delay: 0.13,
        attack: 0.01,
        pan: clamp(p - 0.35, -0.9, 0.9),
      });
    }
  }
}

export const sound = new SoundEngine();

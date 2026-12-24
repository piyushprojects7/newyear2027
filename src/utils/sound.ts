/**
 * Lightweight Web Audio sound-effect engine (zero assets, fully synthesized).
 * - Lazily creates an AudioContext on the first user gesture (autoplay-safe).
 * - No-ops when muted or before audio is unlocked.
 * - Warm, musical palette: mallet/bell notes, soft low-passed air, low booms,
 *   stereo-panned fireworks and a subtle echo tail (no shrill beeps or hiss).
 * - Persists the mute preference in localStorage.
 */

const STORAGE_KEY = 'newyear-sound-enabled';
const BASE_VOLUME = 0.56;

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

interface NoteOptions {
  duration?: number;
  gain?: number;
  delay?: number;
  pan?: number;
  attack?: number;
  /** Level of the octave shimmer partial relative to the fundamental. */
  shimmer?: number;
  /** Level of the warm lower-octave body relative to the fundamental. */
  body?: number;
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

      // Gentle warmth: rolls off the very top end so nothing sounds piercing.
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 6800;
      warm.Q.value = 0.4;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 20;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.25;

      master.connect(warm);
      warm.connect(compressor);
      compressor.connect(ctx.destination);

      // Subtle stereo echo tail: gives mallets & chimes a little night-air space.
      const send = ctx.createGain();
      send.gain.value = 0.1;
      master.connect(send);

      const makeEchoLine = (time: number, pan: number, feedbackAmount: number) => {
        const delay = ctx.createDelay(1);
        delay.delayTime.value = time;
        const damp = ctx.createBiquadFilter();
        damp.type = 'lowpass';
        damp.frequency.value = 2400;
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
      makeEchoLine(0.21, -0.5, 0.2);
      makeEchoLine(0.33, 0.5, 0.16);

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
    const wasEnabled = this.enabled;

    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage failures.
    }

    if (next) {
      this.enabled = true;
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
    } else {
      const ctx = this.ctx;
      if (wasEnabled && ctx && this.master) {
        const now = ctx.currentTime;
        if (ctx.state === 'running') {
          // Let the little "sound off" blip finish before fading the master bus
          this.playToggleOff();
          this.master.gain.setValueAtTime(this.master.gain.value, now);
          this.master.gain.setTargetAtTime(0.0001, now + 0.18, 0.03);
        } else {
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setTargetAtTime(0.0001, now, 0.025);
        }
      }
      this.enabled = false;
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

  /**
   * Warm mallet/bell note: sine fundamental + quiet octave shimmer + soft
   * sub-octave body. Tiny random detune keeps repeated notes organic.
   */
  private note(freq: number, options: NoteOptions = {}): void {
    const duration = options.duration ?? 0.42;
    const gain = options.gain ?? 0.045;
    const delay = options.delay ?? 0;
    const pan = options.pan ?? 0;
    const attack = options.attack ?? 0.007;
    const f = freq * (1 + (Math.random() - 0.5) * 0.006);

    this.tone({ freq: f, type: 'sine', duration, gain, delay, attack, pan });
    this.tone({
      freq: f * 2,
      type: 'sine',
      duration: duration * 0.52,
      gain: gain * (options.shimmer ?? 0.22),
      delay,
      attack,
      pan,
    });
    if (freq >= 180) {
      this.tone({
        freq: f * 0.5,
        type: 'triangle',
        duration: duration * 0.48,
        gain: gain * (options.body ?? 0.3),
        delay,
        attack,
        pan,
      });
    }
  }

  /** Marimba-like note: soft mallet transient + warm bell note. */
  private mallet(freq: number, options: NoteOptions = {}): void {
    this.note(freq, { duration: 0.34, ...options });
    this.noiseBurst({
      duration: 0.022,
      gain: Math.min(0.009, (options.gain ?? 0.04) * 0.2),
      filter: 'lowpass',
      freqStart: Math.min(2200, Math.max(700, freq * 2.8)),
      q: 0.8,
      attack: 0.001,
      delay: options.delay ?? 0,
      pan: options.pan ?? 0,
    });
  }

  /** Soft low-passed air / wind layer (never a hissy static burst). */
  private air(
    options: Pick<NoiseOptions, 'duration' | 'gain' | 'delay' | 'freqStart' | 'freqEnd' | 'attack' | 'pan'> & {
      q?: number;
      filter?: BiquadFilterType;
    }
  ): void {
    this.noiseBurst({
      duration: options.duration,
      gain: options.gain,
      delay: options.delay,
      filter: options.filter ?? 'bandpass',
      freqStart: options.freqStart,
      freqEnd: options.freqEnd,
      q: options.q ?? 0.6,
      attack: options.attack ?? 0.08,
      pan: options.pan,
    });
  }

  /** Soft wooden tick for primary buttons and small controls. */
  playClick(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastClickAt < 40) return;
    this.lastClickAt = now;
    this.mallet(523.25, { duration: 0.13, gain: 0.034, attack: 0.004 });
    this.tone({ freq: 329.63, type: 'triangle', duration: 0.08, gain: 0.012, attack: 0.003 });
  }

  /** Two-note mallet lift for jumping between sections. */
  playNav(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastClickAt < 70) return;
    this.lastClickAt = now;
    this.air({ duration: 0.36, gain: 0.011, freqStart: 320, freqEnd: 1100, q: 0.55, attack: 0.12 });
    this.mallet(659.25, { duration: 0.36, gain: 0.038, delay: 0.01, pan: -0.12 });
    this.mallet(987.77, { duration: 0.44, gain: 0.03, delay: 0.09, pan: 0.12 });
  }

  /** Quick mallet riffle + rising pentatonic run for "Surprise me". */
  playShuffle(): void {
    if (!this.enabled) return;
    for (let i = 0; i < 4; i++) {
      this.noiseBurst({
        duration: 0.022,
        gain: 0.007,
        filter: 'lowpass',
        freqStart: 1500 + i * 260,
        q: 0.8,
        attack: 0.002,
        delay: i * 0.034,
        pan: (i - 1.5) * 0.16,
      });
    }
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => {
      this.mallet(freq, {
        duration: 0.26 + index * 0.02,
        gain: 0.034 - index * 0.002,
        delay: 0.05 + index * 0.052,
        pan: (index - 1.5) * 0.12,
      });
    });
  }

  /** Gentle falling two-note mallet when muting sound effects. */
  playToggleOff(): void {
    if (!this.enabled) return;
    this.mallet(783.99, { duration: 0.24, gain: 0.034 });
    this.mallet(587.33, { duration: 0.32, gain: 0.028, delay: 0.08 });
  }

  /** Soft single mallet note for wish suggestions. */
  playChip(): void {
    if (!this.enabled) return;
    this.mallet(880, { duration: 0.28, gain: 0.036 });
    this.mallet(1318.51, { duration: 0.32, gain: 0.02, delay: 0.058 });
  }

  /** Rising three-note mallet chime when sound is switched on. */
  playToggleOn(): void {
    if (!this.enabled) return;
    [587.33, 880, 1174.66].forEach((freq, index) => {
      this.mallet(freq, {
        duration: 0.38 + index * 0.04,
        gain: 0.035 - index * 0.004,
        delay: index * 0.075,
      });
    });
  }

  /** Soft breath of air + rising two-note swell for the curtain lifting. */
  playWhoosh(): void {
    if (!this.enabled) return;
    this.air({ duration: 0.78, gain: 0.028, freqStart: 340, freqEnd: 1500, q: 0.55, attack: 0.22 });
    this.tone({ freq: 196, endFreq: 392, type: 'sine', duration: 0.64, gain: 0.024, attack: 0.18 });
    this.mallet(587.33, { duration: 0.52, gain: 0.022, delay: 0.08 });
    this.mallet(880, { duration: 0.58, gain: 0.017, delay: 0.19 });
  }

  /** --- Opening animation: 2026 → 2027 swap cues --------------------------- */

  /** Soft rising three-note marimba "ready?" during the anticipation squash. */
  playDigitWindup(): void {
    if (!this.enabled) return;
    [523.25, 587.33, 698.46].forEach((freq, index) => {
      this.mallet(freq, {
        duration: 0.18,
        gain: 0.03 + index * 0.003,
        delay: index * 0.048,
        attack: 0.005,
      });
    });
    this.air({ duration: 0.24, gain: 0.009, freqStart: 280, freqEnd: 900, q: 0.55, attack: 0.1 });
  }

  /** Bouncy falling mallet pair + soft puff as the old 6 hops away. */
  playDigitOut(): void {
    if (!this.enabled) return;
    this.mallet(783.99, { duration: 0.26, gain: 0.04, attack: 0.004 });
    this.mallet(587.33, { duration: 0.34, gain: 0.034, delay: 0.09, attack: 0.004 });
    this.tone({ freq: 392, endFreq: 293.66, type: 'triangle', duration: 0.3, gain: 0.022, delay: 0.02, attack: 0.012 });
    this.air({ duration: 0.36, gain: 0.018, freqStart: 950, freqEnd: 320, q: 0.55, attack: 0.06 });
  }

  /** Velvety falling glissando + two soft mallets as the golden 7 drops in. */
  playDigitDrop(): void {
    if (!this.enabled) return;
    this.tone({ freq: 880, endFreq: 587.33, type: 'sine', duration: 0.4, gain: 0.023, attack: 0.06 });
    this.mallet(783.99, { duration: 0.3, gain: 0.027, delay: 0.06, pan: -0.1 });
    this.mallet(659.25, { duration: 0.32, gain: 0.025, delay: 0.155, pan: 0.1 });
    this.air({ duration: 0.42, gain: 0.02, freqStart: 1500, freqEnd: 420, q: 0.55, attack: 0.1 });
  }

  /** Soft thump + warm G-major mallet/bell cascade as the 7 lands. */
  playDigitLand(): void {
    if (!this.enabled) return;
    // Low, rounded impact (felt more than heard)
    this.tone({ freq: 110, endFreq: 46, type: 'sine', duration: 0.36, gain: 0.12, attack: 0.004 });
    this.tone({ freq: 82, endFreq: 42, type: 'triangle', duration: 0.28, gain: 0.036, attack: 0.004 });
    this.noiseBurst({
      duration: 0.22,
      gain: 0.032,
      filter: 'lowpass',
      freqStart: 620,
      freqEnd: 160,
      q: 0.6,
      attack: 0.004,
    });

    // G major arpeggio: G4 - B4 - D5 - G5
    [392, 493.88, 587.33, 783.99].forEach((freq, index) => {
      this.note(freq, {
        duration: 0.62 + index * 0.04,
        gain: 0.044 - index * 0.003,
        delay: 0.014 + index * 0.058,
        attack: 0.008,
        pan: (index - 1.5) * 0.08,
      });
    });
    this.mallet(1174.66, { duration: 0.5, gain: 0.017, delay: 0.25, pan: 0.12 });
    this.mallet(1567.98, { duration: 0.46, gain: 0.011, delay: 0.34, pan: -0.12 });
    this.air({ duration: 0.5, gain: 0.008, freqStart: 1800, freqEnd: 3600, q: 0.6, attack: 0.16, delay: 0.08 });
  }

  /** --- Celebration & sharing cues ----------------------------------------- */

  /** Warm pentatonic mallet arpeggio for link copied / shared. */
  playSuccess(): void {
    if (!this.enabled) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, index) => {
      this.note(freq, {
        duration: 0.48 + index * 0.02,
        gain: 0.042 - index * 0.003,
        delay: index * 0.068,
        attack: 0.006,
        pan: (index - 2) * 0.08,
      });
    });
    this.note(1567.98, { duration: 0.56, gain: 0.02, delay: 0.32 });
    this.air({ duration: 0.34, gain: 0.01, freqStart: 500, freqEnd: 1800, q: 0.55, attack: 0.09, delay: 0.04 });
  }

  /** Share button: soft air swell + bright mallet chord. */
  playShare(): void {
    if (!this.enabled) return;
    this.air({ duration: 0.38, gain: 0.015, freqStart: 420, freqEnd: 1600, q: 0.55, attack: 0.09 });
    [659.25, 783.99, 987.77, 1174.66].forEach((freq, index) => {
      this.note(freq, {
        duration: 0.46,
        gain: 0.04 - index * 0.003,
        delay: 0.03 + index * 0.055,
        attack: 0.006,
        pan: (index - 1.5) * 0.1,
      });
    });
  }

  /** Warm chime cascade for opening the greeting. */
  playCelebration(): void {
    if (!this.enabled) return;
    this.air({ duration: 0.85, gain: 0.02, freqStart: 300, freqEnd: 1300, q: 0.55, attack: 0.2 });
    // Warm foundation
    this.tone({ freq: 130.81, type: 'triangle', duration: 1.1, gain: 0.032, attack: 0.06 });
    this.tone({ freq: 196, type: 'triangle', duration: 1.0, gain: 0.024, delay: 0.04, attack: 0.06 });

    const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.51];
    notes.forEach((freq, index) => {
      const delay = 0.05 + index * 0.07;
      this.note(freq, {
        duration: 0.68 + index * 0.02,
        gain: 0.038 - index * 0.0025,
        delay,
        attack: 0.01,
        pan: (index - 3) * 0.07,
      });
    });
    this.note(1567.98, { duration: 0.62, gain: 0.016, delay: 0.64 });
  }

  /** --- Fireworks cues ----------------------------------------------------- */

  /** Soft rising air swell + low whistle when a firework shell lifts off. */
  playFireworkLaunch(pan = 0): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.lastLaunchAt < 100) return;
    this.lastLaunchAt = now;

    const p = clamp(pan, -0.85, 0.85);
    this.air({
      duration: 0.7,
      gain: 0.022,
      freqStart: 260 + Math.random() * 80,
      freqEnd: 1100 + Math.random() * 250,
      q: 0.55,
      attack: 0.22,
      pan: p,
    });
    this.tone({
      freq: 280 + Math.random() * 60,
      endFreq: 720 + Math.random() * 120,
      type: 'sine',
      duration: 0.66,
      gain: 0.02,
      attack: 0.16,
      pan: p * 0.8,
    });
    this.tone({
      freq: 140 + Math.random() * 30,
      endFreq: 360,
      type: 'triangle',
      duration: 0.62,
      gain: 0.012,
      attack: 0.18,
      pan: p * 0.6,
    });
  }

  /** Deep rounded boom + soft crackle + faint sparkle when a shell bursts. */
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
    const base = 108 + Math.random() * 44;
    const p = clamp(pan, -0.85, 0.85);

    // Low sub thump + warm boom body
    this.tone({
      freq: base,
      endFreq: 40 + Math.random() * 8,
      type: 'sine',
      duration: 0.56,
      gain: 0.19 * power,
      attack: 0.006,
      pan: p * 0.5,
    });
    this.tone({
      freq: base * 0.6,
      endFreq: 46,
      type: 'triangle',
      duration: 0.4,
      gain: 0.06 * power,
      attack: 0.005,
      pan: p,
    });

    // Rounded low-passed smoke/body (no harsh static)
    this.noiseBurst({
      duration: 0.6,
      gain: 0.075 * power,
      filter: 'lowpass',
      freqStart: 1500,
      freqEnd: 260,
      q: 0.6,
      attack: 0.004,
      pan: p * 0.7,
    });
    this.noiseBurst({
      duration: 0.45,
      gain: 0.018 * power,
      filter: 'bandpass',
      freqStart: 1300,
      freqEnd: 600,
      q: 0.7,
      attack: 0.03,
      delay: 0.03,
      pan: -p * 0.4,
    });

    // Scattered soft crackles across the stereo field
    const pops = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < pops; i++) {
      this.noiseBurst({
        duration: 0.035 + Math.random() * 0.04,
        gain: 0.012 + Math.random() * 0.016,
        filter: 'bandpass',
        freqStart: 900 + Math.random() * 1400,
        q: 1.8,
        attack: 0.002,
        delay: 0.1 + Math.random() * 0.45,
        pan: clamp(p + (Math.random() - 0.5) * 0.9, -0.9, 0.9),
      });
    }

    // Gentle airy glitter tail
    this.noiseBurst({
      duration: 0.65,
      gain: 0.008 * power,
      filter: 'lowpass',
      freqStart: 3000,
      freqEnd: 1500,
      q: 0.5,
      attack: 0.12,
      delay: 0.2,
      pan: p * 0.3,
    });

    // Faint starry shimmer tails
    if (Math.random() < 0.55) {
      this.note(1174.66 + Math.random() * 400, {
        duration: 0.42,
        gain: 0.011,
        delay: 0.06,
        attack: 0.012,
        pan: clamp(p + 0.35, -0.9, 0.9),
      });
      this.note(1567.98 + Math.random() * 500, {
        duration: 0.36,
        gain: 0.008,
        delay: 0.14,
        attack: 0.012,
        pan: clamp(p - 0.35, -0.9, 0.9),
      });
    }
  }
}

export const sound = new SoundEngine();

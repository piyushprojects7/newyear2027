import { useEffect, useRef, useState } from 'react';
import { sound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

export interface FireworksControls {
  /** Launch a single rocket toward (optional) viewport coordinates. */
  launch: (x?: number, y?: number) => void;
  /** Celebratory multi-shell volley. */
  finale: () => void;
}

interface MidnightAmbientProps {
  scrollProgressRef: React.MutableRefObject<number>;
  controlsRef?: React.MutableRefObject<FireworksControls | null>;
  year: number;
}

interface DustParticle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  phase: number;
  speed: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  palette: number;
  scale: number;
  silent: boolean;
  trail: TrailPoint[];
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  alpha: number;
  decay: number;
  size: number;
  gravity: number;
  drag: number;
  trail: TrailPoint[];
  phase: number;
}

interface Flash {
  x: number;
  y: number;
  radius: number;
  alpha: number;
  decay: number;
  color: string;
}

interface PendingLaunch {
  fireAt: number;
  x: number;
  y: number;
  paletteIdx: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  speed: number;
  alpha: number;
  decay: number;
  color: string;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
}

const PALETTES: string[][] = [
  ['#f6d98e', '#fff4d6', '#e3b459'], // Champagne gold
  ['#fb7185', '#fecdd3', '#f4d082'], // Rose gold
  ['#93c5fd', '#e0f2fe', '#f4d082'], // Sapphire & gold
  ['#fff7ed', '#fde68a', '#f59e0b'], // Incandescent willow
  ['#f4d082', '#fda4af', '#c4b5fd'], // Gold, rose & violet
];

const NON_LAUNCH_SELECTOR =
  'input, textarea, select, button, a, label, [role="button"], .share-form-sheet, .postcard, .wish-band, .marquee-band, .topbar, .pp-footer, .doodle-overlay';

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/**
 * Silky-smooth 60-120fps New Year midnight sky:
 * - Rich layered midnight aurora gradient + parallax 2027 watermark
 * - Gently drifting warm champagne & sapphire starlight dust
 * - Automatic + interactive fireworks (tap the sky to launch a shell)
 * - Zero React re-renders during scroll, auto-pauses when tab is hidden
 */
export function MidnightAmbient({ scrollProgressRef, controlsRef, year }: MidnightAmbientProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const yearRef = useRef<HTMLDivElement | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setReduced(true);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    // Phones/tablets get lighter particle budgets so fireworks stay smooth on mobile GPUs
    const isTouch =
      window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    const cores = navigator.hardwareConcurrency ?? 8;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const lowPower = isTouch && (cores <= 4 || memory <= 4);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768 || isTouch;
    let dprCap = isMobile ? (lowPower ? 1 : 1.25) : 1.5;
    let dpr = Math.min(window.devicePixelRatio || 1, dprCap);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768 || isTouch;
      dprCap = isMobile ? (lowPower ? 1 : 1.25) : 1.5;
      dpr = Math.min(window.devicePixelRatio || 1, dprCap);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // --- Starlight dust -----------------------------------------------------
    const dustCount = lowPower ? 30 : isMobile ? 42 : 105;
    const dustColors = ['#f4d082', '#fff8e7', '#93c5fd', '#fda4af'];
    const dust: DustParticle[] = Array.from({ length: dustCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.5,
      vy: -(0.08 + Math.random() * 0.22),
      vx: (Math.random() - 0.5) * 0.14,
      phase: Math.random() * Math.PI * 2,
      speed: 0.7 + Math.random() * 1.4,
      color: dustColors[i % dustColors.length],
    }));

    // --- Fireworks ----------------------------------------------------------
    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];
    const flashes: Flash[] = [];
    const ripples: Ripple[] = [];
    const shockwaves: Shockwave[] = [];
    const shootingStars: ShootingStar[] = [];
    const pendingLaunches: PendingLaunch[] = [];
    const maxSparks = lowPower ? 520 : isMobile ? 820 : 1800;
    const maxRockets = lowPower ? 5 : isMobile ? 7 : 10;
    const maxSparkTrail = isMobile ? 4 : 6;

    const spawnBurst = (x: number, y: number, paletteIdx?: number, scale = 1) => {
      if (sparks.length >= maxSparks) return;

      const palette = PALETTES[paletteIdx ?? Math.floor(Math.random() * PALETTES.length)];
      const styleRoll = Math.random();
      const style = styleRoll < 0.58 ? 'peony' : styleRoll < 0.84 ? 'willow' : 'ring';
      const willow = style === 'willow';
      const baseCount = lowPower
        ? 26 + Math.random() * 10
        : isMobile
          ? 32 + Math.random() * 12
          : 66 + Math.random() * 24;
      const styleCount = style === 'ring' ? baseCount * 0.64 : willow ? baseCount * 0.8 : baseCount;
      const count = Math.max(12, Math.round(styleCount * scale));
      const speedScale = (isMobile ? 0.72 : 1) * scale;

      for (let i = 0; i < count; i++) {
        const jitter = style === 'ring' ? 0.025 : style === 'willow' ? 0.1 : 0.16;
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * jitter;
        let ring: number;
        if (style === 'ring') {
          // Crisp circular halo shell
          ring = (3.5 + Math.random() * 0.32) * speedScale;
        } else if (willow) {
          ring = (1.9 + Math.random() * 3.2) * speedScale;
        } else {
          ring =
            (i % 2 === 0 ? 3.4 + Math.random() * 1.4 : 1.7 + Math.random() * 1.2) * speedScale;
        }
        const speed = ring;

        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 1,
          decay:
            style === 'ring'
              ? 0.013 + Math.random() * 0.008
              : willow
                ? 0.008 + Math.random() * 0.007
                : 0.0105 + Math.random() * 0.011,
          size: style === 'ring' ? 1.5 + Math.random() * 1.3 : 1.2 + Math.random() * 1.7,
          gravity: willow ? 0.068 : style === 'ring' ? 0.03 : 0.042,
          drag: style === 'ring' ? 0.962 : willow ? 0.972 : 0.967,
          trail: [{ x, y }],
          phase: Math.random() * Math.PI * 2,
        });
      }

      // Slow twinkling glitter motes that drift down after the main shell blooms
      const glitterCount = lowPower ? 4 : isMobile ? 7 : 14;
      for (let i = 0; i < glitterCount && sparks.length < maxSparks; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.45 + Math.random() * 1.5) * speedScale;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.3,
          color: i % 2 === 0 ? palette[1] : '#fff4d6',
          alpha: 0.9,
          decay: 0.004 + Math.random() * 0.004,
          size: 0.8 + Math.random() * 0.9,
          gravity: 0.014 + Math.random() * 0.01,
          drag: 0.988,
          trail: [{ x, y }],
          phase: Math.random() * Math.PI * 2,
        });
      }

      flashes.push({
        x,
        y,
        radius: (isMobile ? 74 : 118) * scale * (style === 'ring' ? 0.86 : 1),
        alpha: 0.34,
        decay: 0.024,
        color: palette[1],
      });

      shockwaves.push({
        x,
        y,
        radius: (isMobile ? 9 : 12) * scale,
        speed: (isMobile ? 2.6 : 3.6) * scale,
        alpha: 0.5,
        decay: 0.02,
        color: palette[1],
      });
      if (shockwaves.length > 16) shockwaves.shift();
    };

    const spawnRocket = (
      targetX?: number,
      targetY?: number,
      opts?: { paletteIdx?: number; silent?: boolean; scale?: number }
    ) => {
      if (rockets.length >= maxRockets) return;

      const explicit = targetX != null && targetY != null;
      const tx = clamp(targetX ?? width * (0.14 + Math.random() * 0.72), 26, width - 26);
      const ty = clamp(
        targetY ?? height * (0.14 + Math.random() * 0.32),
        Math.max(70, height * 0.07),
        height * 0.62
      );
      const startY = height + 12;
      const dist = Math.max(80, startY - ty);
      const speed = 9.2 + Math.sqrt(dist) * 0.24;
      const frames = Math.max(8, dist / speed);
      const startX = tx + (explicit ? 0 : (Math.random() - 0.5) * width * 0.08);
      const vx = (tx - startX) / frames;
      const silent = opts?.silent ?? false;

      rockets.push({
        x: startX,
        y: startY,
        vx,
        vy: -speed,
        targetY: ty,
        palette: opts?.paletteIdx ?? Math.floor(Math.random() * PALETTES.length),
        scale: opts?.scale ?? 1,
        silent,
        trail: [{ x: startX, y: startY }],
      });

      if (!silent) {
        sound.playFireworkLaunch(clamp(((startX / width) * 2 - 1) * 0.6, -0.8, 0.8));
      }
    };

    const spawnFinale = () => {
      const now = performance.now();
      const s = isMobile ? 0.96 : 1.16;

      // Beat 0: Instant triple-shell grand opening bloom across the sky
      spawnBurst(width * 0.5, height * 0.26, 0, s * 1.08);
      sound.playFireworkBurst(1.15, 0);

      window.setTimeout(() => {
        spawnBurst(width * 0.24, height * 0.3, 1, s * 0.95);
        sound.playFireworkBurst(1.0, -0.5);
      }, 150);

      window.setTimeout(() => {
        spawnBurst(width * 0.76, height * 0.28, 2, s * 0.95);
        sound.playFireworkBurst(1.0, 0.5);
      }, 290);

      // Beat 1: Rapid ascending sweep of rockets
      spawnRocket(width * 0.16, height * 0.24, { paletteIdx: 0, scale: 1.05 });
      pendingLaunches.push(
        { fireAt: now + 180, x: width * 0.38, y: height * 0.19, paletteIdx: 4 },
        { fireAt: now + 320, x: width * 0.62, y: height * 0.22, paletteIdx: 1 },
        { fireAt: now + 460, x: width * 0.84, y: height * 0.27, paletteIdx: 3 },
        // Beat 2: Big rhythmic second climax
        { fireAt: now + 780, x: width * 0.3, y: height * 0.28, paletteIdx: 2 },
        { fireAt: now + 900, x: width * 0.7, y: height * 0.22, paletteIdx: 0 },
        { fireAt: now + 1080, x: width * 0.5, y: height * 0.17, paletteIdx: 3 },
        { fireAt: now + 1260, x: width * 0.44, y: height * 0.34, paletteIdx: 1 }
      );
    };

    if (controlsRef) {
      controlsRef.current = {
        launch: (x, y) => spawnRocket(x, y, { scale: 1.05 }),
        finale: spawnFinale,
      };
    }

    const isLaunchable = (target: HTMLElement | null) =>
      Boolean(target && !target.closest(NON_LAUNCH_SELECTOR));

    const launchAt = (x: number, y: number) => {
      ripples.push({ x, y, radius: 4, alpha: 0.7 });
      if (ripples.length > 6) ripples.shift();
      spawnRocket(x, y, { scale: 1.05 });
      vibrate(8);
    };

    // Mouse: launch on press. Touch: launch on a clean tap so scroll-drags never misfire.
    let touchStart: { id: number; x: number; y: number; target: HTMLElement | null } | null =
      null;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.pointerType === 'mouse') {
        if (e.button !== 0 || !isLaunchable(target)) return;
        launchAt(e.clientX, e.clientY);
        return;
      }
      touchStart = { id: e.pointerId, x: e.clientX, y: e.clientY, target };
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !touchStart || touchStart.id !== e.pointerId) return;
      const start = touchStart;
      touchStart = null;
      const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
      if (moved > 14 || !isLaunchable(start.target)) return;
      launchAt(e.clientX, e.clientY);
    };

    const handlePointerCancel = () => {
      touchStart = null;
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerCancel, { passive: true });

    let rafId = 0;
    let isRunning = true;
    let smoothedScroll = 0;
    let lastNow = performance.now();
    let nextAutoLaunchAt = performance.now() + 650;
    let nextShootingStarAt = performance.now() + 1800;

    const animate = (now: number) => {
      if (!isRunning) return;
      rafId = window.requestAnimationFrame(animate);

      // Normalize physics to 60fps so 120Hz displays look identical
      const dt = clamp((now - lastNow) / 16.6667, 0.25, 2.4);
      lastNow = now;

      const targetScroll = scrollProgressRef.current;
      smoothedScroll += (targetScroll - smoothedScroll) * 0.14;

      if (yearRef.current) {
        const yOffset = smoothedScroll * -80;
        const opacity = Math.max(0.03, 0.11 - smoothedScroll * 0.08);
        yearRef.current.style.transform = `translate3d(-50%, calc(-50% + ${yOffset.toFixed(1)}px), 0) scale(${(1 + smoothedScroll * 0.08).toFixed(3)})`;
        yearRef.current.style.opacity = opacity.toFixed(3);
      }

      ctx.clearRect(0, 0, width, height);

      // Starlight dust
      for (let i = 0; i < dust.length; i++) {
        const p = dust[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        if (p.y < -8) p.y = height + 8;
        if (p.x < -8) p.x = width + 8;
        if (p.x > width + 8) p.x = -8;

        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(now * 0.0012 * p.speed + p.phase));
        const scrollShiftY = (p.y - smoothedScroll * 70 + height * 2) % height;

        ctx.globalAlpha = tw * 0.75;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, scrollShiftY, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // --- Auto fireworks ---------------------------------------------------
      const heroVisible = window.scrollY < window.innerHeight * 0.85;
      if (now >= nextAutoLaunchAt) {
        if (rockets.length < (isMobile ? 2 : 3) && pendingLaunches.length === 0) {
          // Silent once the hero leaves view so reading/typing stays calm
          spawnRocket(undefined, undefined, { silent: !heroVisible });
        }
        nextAutoLaunchAt =
          now + (heroVisible ? 1300 + Math.random() * 1200 : 2800 + Math.random() * 2200);
      }

      for (let i = pendingLaunches.length - 1; i >= 0; i--) {
        if (now >= pendingLaunches[i].fireAt) {
          const item = pendingLaunches.splice(i, 1)[0];
          spawnRocket(item.x, item.y, { paletteIdx: item.paletteIdx });
        }
      }

      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // Occasional shooting star for a living night sky
      if (now >= nextShootingStarAt) {
        if (shootingStars.length < 2 && width > 320) {
          const startX = width * (0.08 + Math.random() * 0.64);
          const startY = height * (0.05 + Math.random() * 0.24);
          const angle = Math.PI * (0.2 + Math.random() * 0.14);
          const speed = 7.5 + Math.random() * 4;
          shootingStars.push({
            x: startX,
            y: startY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0,
            maxLife: 52 + Math.random() * 26,
            length: (isMobile ? 48 : 76) + Math.random() * 44,
          });
        }
        nextShootingStarAt = now + 3600 + Math.random() * 4800;
      }
      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const s = shootingStars[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life += dt;
        if (s.life >= s.maxLife || s.x > width + 80 || s.y > height + 80) {
          shootingStars.splice(i, 1);
          continue;
        }
        const progress = s.life / s.maxLife;
        const fade = Math.sin(Math.min(1, progress) * Math.PI);
        const mag = Math.hypot(s.vx, s.vy) || 1;
        const tailX = s.x - (s.vx / mag) * s.length;
        const tailY = s.y - (s.vy / mag) * s.length;
        const streak = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
        streak.addColorStop(0, `rgba(255, 248, 231, ${(0.9 * fade).toFixed(3)})`);
        streak.addColorStop(1, 'rgba(255, 248, 231, 0)');
        ctx.globalAlpha = 1;
        ctx.strokeStyle = streak;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
        ctx.globalAlpha = 0.85 * fade;
        ctx.fillStyle = '#fff8e7';
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Expanding shockwave rings from each burst
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const wave = shockwaves[i];
        wave.radius += wave.speed * dt;
        wave.alpha -= wave.decay * dt;
        if (wave.alpha <= 0.01) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = wave.alpha;
        ctx.strokeStyle = wave.color;
        ctx.lineWidth = 1 + wave.alpha * 2.6;
        ctx.beginPath();
        ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Touch ripples: instant visual feedback while the shell travels up
      for (let i = ripples.length - 1; i >= 0; i--) {
        const ripple = ripples[i];
        ripple.radius += 2.6 * dt;
        ripple.alpha -= 0.045 * dt;
        if (ripple.alpha <= 0.01) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = ripple.alpha;
        ctx.strokeStyle = '#f4d082';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fff4d6';
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Burst flashes
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.alpha -= f.decay * dt;
        if (f.alpha <= 0.01) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
        grad.addColorStop(0, f.color);
        grad.addColorStop(0.25, f.color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = f.alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rockets with fading gold tails
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.vy += 0.042 * dt;
        r.x += r.vx * dt;
        r.y += r.vy * dt;

        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 11) r.trail.shift();

        ctx.strokeStyle = '#f4d082';
        ctx.lineWidth = 2;
        for (let t = 1; t < r.trail.length; t++) {
          ctx.globalAlpha = (t / r.trail.length) * 0.8;
          ctx.beginPath();
          ctx.moveTo(r.trail[t - 1].x, r.trail[t - 1].y);
          ctx.lineTo(r.trail[t].x, r.trail[t].y);
          ctx.stroke();
        }

        // Soft glowing head so the rocket reads as a bright ember
        const headGlow = ctx.createRadialGradient(r.x, r.y, 0, r.x, r.y, 13);
        headGlow.addColorStop(0, 'rgba(255, 244, 214, 0.55)');
        headGlow.addColorStop(0.45, 'rgba(244, 208, 130, 0.22)');
        headGlow.addColorStop(1, 'rgba(244, 208, 130, 0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 13, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.3, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.7) {
          spawnBurst(r.x, r.y, r.palette, r.scale);
          if (!r.silent) {
            sound.playFireworkBurst(r.scale, clamp(((r.x / width) * 2 - 1) * 0.7, -0.8, 0.8));
          }
          rockets.splice(i, 1);
        }
      }

      // Exploding sparks with glowing tails
      const alphaScale = Math.max(0.7, 1 - smoothedScroll * 0.3);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        const drag = Math.pow(p.drag, dt);
        p.vx *= drag;
        p.vy = p.vy * drag + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.alpha -= p.decay * dt;

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > maxSparkTrail) p.trail.shift();

        if (p.alpha <= 0.02 || p.y > height + 40) {
          sparks.splice(i, 1);
          continue;
        }

        const drawAlpha = Math.min(1, p.alpha * 1.15) * alphaScale;

        ctx.globalAlpha = drawAlpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.85;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) {
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        ctx.stroke();

        // Flickering heads as sparks burn out
        const flicker = 0.62 + 0.38 * Math.sin(now * 0.02 + p.phase);
        ctx.globalAlpha = p.alpha > 0.5 ? drawAlpha : drawAlpha * flicker;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.alpha > 0.4 ? 1 : 0.78), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        isRunning = false;
        window.cancelAnimationFrame(rafId);
      } else if (!isRunning) {
        isRunning = true;
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    rafId = window.requestAnimationFrame(animate);

    return () => {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      if (controlsRef) controlsRef.current = null;
    };
  }, [scrollProgressRef, controlsRef]);

  return (
    <div className="sky-backdrop" aria-hidden="true">
      <div className="sky-gradient" />
      <div className="sky-orb sky-orb--gold" />
      <div className="sky-orb sky-orb--sapphire" />
      <div ref={yearRef} className="sky-year-watermark">
        {year}
      </div>
      {!reduced && <canvas ref={canvasRef} className="sky-canvas" />}
    </div>
  );
}

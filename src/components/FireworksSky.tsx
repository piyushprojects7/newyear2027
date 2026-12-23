import { useEffect, useRef, useState } from 'react';

interface FireworksSkyProps {
  scrollProgressRef: React.MutableRefObject<number>;
  pulseRef: React.MutableRefObject<number>;
  year: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  hue: string;
  trail: { x: number; y: number }[];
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
  trail: { x: number; y: number }[];
}

const PALETTES = [
  ['#f6d98e', '#fff4d6', '#e3b459'], // Champagne Gold
  ['#fb7185', '#fecdd3', '#f4d082'], // Rose Gold
  ['#93c5fd', '#e0f2fe', '#f4d082'], // Sapphire & Gold
  ['#fff7ed', '#fde68a', '#f59e0b'], // Incandescent Willow
];

/**
 * Unmistakably New Year 2027 interactive fireworks sky:
 * - Rising rockets with glowing tails
 * - Multi-shell chrysanthemum & willow explosions with gravity trails
 * - Twinkling starfield + floating champagne glitter
 * - Click or tap anywhere to launch a burst!
 */
export function FireworksSky({ scrollProgressRef, pulseRef, year }: FireworksSkyProps) {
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    // Twinkling starfield
    const starCount = width < 640 ? 68 : 130;
    const stars: Star[] = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.6 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      speed: 0.8 + Math.random() * 1.8,
    }));

    const rockets: Rocket[] = [];
    const sparks: Spark[] = [];

    const createBurst = (x: number, y: number, paletteIdx?: number) => {
      const palette = PALETTES[paletteIdx ?? Math.floor(Math.random() * PALETTES.length)];
      const isMobile = width < 640;
      const count = isMobile ? 48 : 82;
      const style = Math.random();

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speedBase =
          style > 0.55
            ? 1.9 + Math.random() * 3.8 // lush willow
            : i % 2 === 0
              ? 3.8 + Math.random() * 1.2 // outer ring
              : 1.8 + Math.random() * 1.1; // inner chrysanthemum ring
        const speed = isMobile ? speedBase * 0.72 : speedBase;

        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.3 + Math.random() * 1.8,
          gravity: style > 0.55 ? 0.068 : 0.045,
          drag: 0.968,
          trail: [{ x, y }],
        });
      }
    };

    const launchRocket = (targetX?: number, targetY?: number) => {
      const x = targetX ?? width * (0.14 + Math.random() * 0.72);
      const y = height + 10;
      const destY = targetY ?? height * (0.14 + Math.random() * 0.34);
      const dist = y - destY;
      const speed = 7.2 + Math.sqrt(Math.max(dist, 80)) * 0.18;
      rockets.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 1.2,
        vy: -speed,
        targetY: destY,
        hue: '#f4d082',
        trail: [{ x, y }],
      });
    };

    // Instant welcoming grand finale burst on load so friends feel WOW immediately
    createBurst(width * 0.5, height * 0.28, 0);
    window.setTimeout(() => createBurst(width * 0.24, height * 0.34, 1), 320);
    window.setTimeout(() => createBurst(width * 0.76, height * 0.26, 2), 620);

    // Interactive click/tap firework burst (ignores clicks directly inside form inputs/buttons)
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('input, button, a, label')) return;
      createBurst(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', handlePointerDown);

    let rafId = 0;
    let frame = 0;
    let lastLaunch = performance.now();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      frame++;

      const scroll = Math.min(Math.max(scrollProgressRef.current, 0), 1);

      // Trigger celebratory triple-burst when user copies/shares a link
      if (pulseRef.current > 0.5) {
        pulseRef.current = 0;
        createBurst(width * 0.3, height * 0.3, 0);
        createBurst(width * 0.7, height * 0.26, 1);
      }

      // Soft parallax on giant 2027 watermark
      if (yearRef.current) {
        const yOffset = scroll * -90;
        const opacity = Math.max(0.03, 0.11 - scroll * 0.08);
        yearRef.current.style.transform = `translate3d(-50%, calc(-50% + ${yOffset}px), 0) scale(${1 + scroll * 0.1})`;
        yearRef.current.style.opacity = String(opacity);
      }

      // Fade trail slightly for silky slow-shutter fireworks
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(6, 9, 20, ${0.24 + scroll * 0.12})`;
      ctx.fillRect(0, 0, width, height);

      // Twinkling stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(now * 0.001 * s.speed + s.phase));
        ctx.fillStyle = `rgba(255, 248, 232, ${tw * 0.65})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Launch new fireworks periodically (more frequent near hero, gentler when reading)
      const interval = scroll < 0.35 ? 1150 : 2400;
      if (now - lastLaunch > interval && rockets.length < 4) {
        launchRocket();
        lastLaunch = now;
      }

      ctx.globalCompositeOperation = 'lighter';

      // Update & draw rising rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.055;
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 10) r.trail.shift();

        ctx.beginPath();
        ctx.moveTo(r.trail[0].x, r.trail[0].y);
        for (let t = 1; t < r.trail.length; t++) {
          ctx.lineTo(r.trail[t].x, r.trail[t].y);
        }
        ctx.strokeStyle = 'rgba(244, 208, 130, 0.72)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.2, 0, Math.PI * 2);
        ctx.fill();

        if (r.y <= r.targetY || r.vy >= -0.6) {
          createBurst(r.x, r.y);
          rockets.splice(i, 1);
        }
      }

      // Update & draw exploding sparks with glowing tails
      const maxAlphaScale = scroll < 0.5 ? 1.0 : 0.62;
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.vy += p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 5) p.trail.shift();

        if (p.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const drawAlpha = p.alpha * maxAlphaScale;
        ctx.globalAlpha = drawAlpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (let t = 1; t < p.trail.length; t++) {
          ctx.lineTo(p.trail[t].x, p.trail[t].y);
        }
        ctx.stroke();

        // Twinkle flicker on fading willow tips
        if (frame % 2 === 0 || p.alpha > 0.35) {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [scrollProgressRef, pulseRef]);

  return (
    <div className="sky-backdrop" aria-hidden="true">
      <div className="sky-gradient" />
      <div ref={yearRef} className="sky-year-watermark">
        {year}
      </div>
      {!reduced && <canvas ref={canvasRef} className="sky-canvas" />}
    </div>
  );
}

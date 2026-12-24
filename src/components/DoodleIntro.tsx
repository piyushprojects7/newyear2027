import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ArrowRight, Volume2 } from 'lucide-react';
import { sound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

interface DoodleIntroProps {
  recipientName: string;
  senderName: string;
  year: number;
  onEnter: () => void;
}

type IntroPhase = 'ready' | 'playing' | 'exiting';

const INTRO_STARS = [
  { left: '10%', top: '14%', size: 3, delay: 0, color: '#f4d082' },
  { left: '22%', top: '72%', size: 2, delay: 0.6, color: '#fff8e7' },
  { left: '82%', top: '20%', size: 2, delay: 0.3, color: '#fda4af' },
  { left: '88%', top: '68%', size: 3, delay: 0.9, color: '#f4d082' },
  { left: '68%', top: '84%', size: 2, delay: 1.2, color: '#93c5fd' },
  { left: '14%', top: '44%', size: 2, delay: 1.5, color: '#fff8e7' },
  { left: '90%', top: '42%', size: 2, delay: 0.2, color: '#f4d082' },
  { left: '38%', top: '10%', size: 2, delay: 1.0, color: '#fda4af' },
  { left: '60%', top: '12%', size: 3, delay: 0.45, color: '#f4d082' },
  { left: '30%', top: '88%', size: 2, delay: 0.8, color: '#93c5fd' },
  { left: '76%', top: '56%', size: 2, delay: 1.35, color: '#fff8e7' },
  { left: '6%', top: '62%', size: 2, delay: 0.25, color: '#fda4af' },
];

/**
 * Playful Google Doodle-inspired New Year intro curtain.
 * Shows 2026 waiting to be swapped for 2027. Tapping "Open your greeting"
 * unlocks audio on that gesture, then plays the 6→7 swap with synced
 * sound effects (windup, spring-away, falling whistle, landing chime),
 * burst rays, ring pulses and a whoosh curtain lift into the greeting.
 * Starting on tap guarantees the intro sounds are never blocked by
 * mobile autoplay policies.
 */
export function DoodleIntro({ recipientName, senderName, year, onEnter }: DoodleIntroProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);
  const busyRef = useRef(false);
  const [phase, setPhase] = useState<IntroPhase>('ready');

  const prevYear = year - 1;
  const prefix = String(year).slice(0, 3); // "202"
  const oldLast = String(prevYear).slice(3); // "6"
  const newLast = String(year).slice(3); // "7"

  // Lightweight entrance while waiting for the tap (no auto swap, so sounds stay in sync)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Quick reveal (<0.55s) so the tap-to-open button is usable right away
        const entrance = gsap.timeline({ defaults: { ease: 'power3.out' } });
        entrance
          .from(
            '.doodle-copy',
            {
              y: 14,
              opacity: 0,
              duration: 0.34,
              stagger: 0.035,
              clearProps: 'transform,opacity',
            },
            0
          )
          .from(
            '.doodle-digit-static',
            {
              y: 24,
              opacity: 0,
              scale: 0.82,
              duration: 0.4,
              stagger: 0.05,
              ease: 'back.out(1.7)',
              clearProps: 'transform,opacity',
            },
            0
          )
          .from(
            '.doodle-digit-old',
            {
              y: 26,
              opacity: 0,
              scale: 0.75,
              duration: 0.42,
              ease: 'back.out(1.7)',
              clearProps: 'transform,opacity',
            },
            0.1
          )
          .from(
            '.doodle-arc',
            {
              scaleX: 0.35,
              opacity: 0,
              duration: 0.34,
              clearProps: 'transform,opacity',
            },
            0.16
          );
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.doodle-ray, .doodle-ring, .doodle-glow', { opacity: 0 });
      });

      return () => mm.revert();
    },
    { scope: overlayRef }
  );

  // Kill handler-created tweens if the intro unmounts mid-transition
  useEffect(
    () => () => {
      timelineRef.current?.kill();
      if (overlayRef.current) gsap.killTweensOf(overlayRef.current);
      gsap.killTweensOf('.doodle-stage');
    },
    []
  );

  const liftCurtain = (fast = false) => {
    const overlay = overlayRef.current;
    setPhase('exiting');
    sound.playWhoosh();

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !overlay) {
      onEnter();
      return;
    }

    gsap.to(overlay, {
      yPercent: -100,
      duration: fast ? 0.5 : 0.72,
      ease: 'power4.inOut',
      onComplete: onEnter,
    });
    gsap.to('.doodle-stage', {
      y: -38,
      opacity: 0,
      duration: 0.42,
      ease: 'power2.in',
    });
  };

  const handleOpen = () => {
    if (busyRef.current) return;
    busyRef.current = true;

    // Called directly inside the tap/click gesture → unlocks audio reliably
    sound.unlock();
    vibrate(10);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !overlayRef.current) {
      liftCurtain(true);
      return;
    }

    setPhase('playing');

    // If the visitor taps mid-entrance, settle everything visible before swapping
    const settleTargets = [
      '.doodle-digit-static',
      '.doodle-digit-old',
      '.doodle-arc',
      '.doodle-copy',
    ];
    gsap.killTweensOf(settleTargets);
    gsap.set(settleTargets, {
      opacity: 1,
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });

    const compact = window.matchMedia('(max-width: 767px), (max-height: 560px)').matches;
    const speed = compact ? 1.28 : 1;

    const tl = gsap.timeline({
      defaults: { ease: 'power3.out' },
      onComplete: () => liftCurtain(false),
    });
    timelineRef.current = tl;

    tl
      // Wind-up squash: tiny rising tick
      .to('.doodle-digit-old', {
        y: 7,
        scaleY: 0.84,
        scaleX: 1.12,
        duration: 0.17,
        ease: 'power2.inOut',
        onStart: () => sound.playDigitWindup(),
      })
      // The 6 springs up & rolls away: playful "boing + zip"
      .to('.doodle-digit-old', {
        y: -132,
        x: 46,
        rotation: 48,
        scaleX: 1.08,
        scaleY: 0.92,
        opacity: 0,
        duration: 0.5,
        ease: 'power2.in',
        onStart: () => sound.playDigitOut(),
      })
      // The golden 7 drops in with squash-and-stretch bounce: falling whistle
      .fromTo(
        '.doodle-digit-new',
        { y: -150, x: -10, scaleY: 1.22, scaleX: 0.82, opacity: 0, rotation: -16 },
        {
          y: 0,
          x: 0,
          scaleY: 1,
          scaleX: 1,
          opacity: 1,
          rotation: 0,
          duration: 0.68,
          ease: 'bounce.out',
          onStart: () => sound.playDigitDrop(),
        },
        '-=0.28'
      )
      // Landing impact: rays burst + soft glow bloom + thump/bell cascade
      .fromTo(
        '.doodle-ray',
        { scaleY: 0, opacity: 0 },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.42,
          stagger: 0.022,
          ease: 'power3.out',
          onStart: () => {
            sound.playDigitLand();
            vibrate([8, 24, 12]);
          },
        },
        '-=0.45'
      )
      .fromTo(
        '.doodle-glow',
        { opacity: 0, scale: 0.4 },
        { opacity: 0.95, scale: 1.4, duration: 0.5, ease: 'power2.out', yoyo: true, repeat: 1 },
        '<'
      )
      .fromTo(
        '.doodle-ring',
        { scale: 0.25, opacity: 0.85 },
        { scale: 1.95, opacity: 0, duration: 0.62, stagger: 0.07, ease: 'power2.out' },
        '<'
      )
      // Celebratory little pulse on the landed 7
      .to(
        '.doodle-digit-new',
        { scale: 1.06, duration: 0.16, yoyo: true, repeat: 1, ease: 'power2.out' },
        1.02
      )
      // Rays retract as the glow fades
      .to(
        '.doodle-ray',
        { opacity: 0, scaleY: 0.32, duration: 0.38, stagger: 0.02, ease: 'power2.in' },
        0.86
      )
      // Tiny hold to let the chime ring before the curtain lifts
      .to({}, { duration: 0.12 });

    // Phones get a brisker swap (~1.2s) while staying synced with the sounds
    tl.timeScale(speed);
  };

  const handleSkip = () => {
    if (busyRef.current) return;
    busyRef.current = true;
    sound.unlock();
    vibrate(8);
    liftCurtain(true);
  };

  const isBusy = phase !== 'ready';

  return (
    <div
      ref={overlayRef}
      className="doodle-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`New Year ${year} greeting intro`}
    >
      <button type="button" className="doodle-skip" onClick={handleSkip} disabled={isBusy}>
        Skip
      </button>

      <span className="doodle-stars" aria-hidden="true">
        {INTRO_STARS.map((star, index) => (
          <span
            key={index}
            className="doodle-star"
            style={{
              left: star.left,
              top: star.top,
              width: star.size,
              height: star.size,
              background: star.color,
              boxShadow: `0 0 ${star.size * 3}px ${star.color}`,
              animationDelay: `${star.delay}s`,
            }}
          />
        ))}
      </span>

      <div className="doodle-stage">
        <p className="doodle-eyebrow doodle-copy">
          {senderName ? `${senderName} sent you a moment` : 'A fresh chapter begins'}
        </p>

        <div className="doodle-year" aria-label={`Transitioning from ${prevYear} to ${year}`}>
          {prefix.split('').map((digit, i) => (
            <span key={`${digit}-${i}`} className="doodle-digit doodle-digit-static">
              {digit}
            </span>
          ))}

          <span className="doodle-swap-slot">
            <span className="doodle-digit doodle-digit-old" aria-hidden="true">
              {oldLast}
            </span>
            <span className="doodle-digit doodle-digit-new">{newLast}</span>

            <span className="doodle-glow" aria-hidden="true" />

            {/* Minimalist geometric burst rays (not sparkles!) */}
            <span className="doodle-burst" aria-hidden="true">
              {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
                <span
                  key={deg}
                  className="doodle-ray-wrap"
                  style={{ transform: `rotate(${deg}deg)` }}
                >
                  <span className="doodle-ray" />
                </span>
              ))}
            </span>

            <span className="doodle-ring" aria-hidden="true" />
            <span className="doodle-ring doodle-ring--rose" aria-hidden="true" />
          </span>
        </div>

        <div className="doodle-arc" aria-hidden="true" />

        <p className="doodle-message doodle-copy">
          Happy New Year, <strong>{recipientName}</strong>
        </p>

        <button
          type="button"
          className="doodle-open-btn doodle-copy"
          onClick={handleOpen}
          disabled={isBusy}
          aria-busy={phase === 'playing'}
        >
          <span>{phase === 'playing' ? 'Opening…' : 'Open your greeting'}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>

        <p className="doodle-sound-hint doodle-copy">
          <Volume2 size={14} aria-hidden="true" />
          <span>Tap to open with sound</span>
        </p>
      </div>
    </div>
  );
}

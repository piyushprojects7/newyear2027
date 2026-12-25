import { useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { vibrate } from '../utils/haptics';
import { sound } from '../utils/sound';

interface DoodleIntroProps {
  recipientName: string;
  senderName: string;
  year: number;
  onEnter: () => void;
  onSoundEnabled?: () => void;
}

/**
 * Tactile luxury New Year 2027 envelope reveal:
 * - Matte obsidian cotton-paper envelope addressed personally to the friend.
 * - Embossed gold wax seal stamped with "27" (or last 2 digits of the year).
 * - Tapping breaks the seal, folds the flap open in 3D, raises the ivory inner
 *   letter card, and fires real metallic foil `canvas-confetti` cannons across
 *   the screen before revealing the main greeting + live fireworks.
 */
export function DoodleIntro({ recipientName, senderName, year, onEnter }: DoodleIntroProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const busyRef = useRef(false);
  const [opened, setOpened] = useState(false);

  const shortYear = String(year).slice(-2); // "27"

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.env-entrance', {
          y: 26,
          opacity: 0,
          duration: 0.8,
          stagger: 0.1,
          ease: 'expo.out',
          clearProps: 'transform,opacity',
        });
      });

      return () => mm.revert();
    },
    { scope: overlayRef }
  );

  useEffect(
    () => () => {
      tlRef.current?.kill();
    },
    []
  );

  const fireConfetti = () => {
    const colors = ['#f4d082', '#fff4d6', '#e3b459', '#fb7185', '#ffffff'];

    // Center gold foil pop right from the seal
    void confetti({
      particleCount: 70,
      spread: 78,
      startVelocity: 40,
      origin: { x: 0.5, y: 0.52 },
      colors,
      ticks: 190,
      scalar: 1.05,
    });

    // Twin side cannons staggered for authentic celebration feel
    window.setTimeout(() => {
      void confetti({
        particleCount: 42,
        angle: 60,
        spread: 56,
        origin: { x: 0, y: 0.65 },
        colors,
        ticks: 210,
      });
      void confetti({
        particleCount: 42,
        angle: 120,
        spread: 56,
        origin: { x: 1, y: 0.65 },
        colors,
        ticks: 210,
      });
    }, 180);
  };

  const handleOpen = () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setOpened(true);
    sound.unlock();
    sound.playOpeningMelody();
    vibrate([12, 26, 16]);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !overlayRef.current) {
      onEnter();
      return;
    }

    const tl = gsap.timeline({
      onComplete: () => {
        fireConfetti();
        onEnter();
      },
    });
    tlRef.current = tl;

    tl.to('.env-seal', {
      scale: 0.55,
      opacity: 0,
      duration: 0.24,
      ease: 'power2.in',
    })
      .to(
        '.env-prompt',
        {
          opacity: 0,
          y: 8,
          duration: 0.2,
          ease: 'power2.in',
        },
        '<'
      )
      // 3D envelope flap folds open smoothly in two halves so z-index swaps cleanly at 90deg
      .to('.env-flap', {
        rotateX: 90,
        duration: 0.28,
        ease: 'power2.in',
      })
      .set('.env-flap', { zIndex: 1 })
      .to('.env-flap', {
        rotateX: 180,
        duration: 0.32,
        ease: 'power2.out',
      })
      // Ivory inner New Year letter rises fully above the pocket so every line is legible
      .to(
        '.env-letter',
        {
          yPercent: -82,
          duration: 0.65,
          ease: 'expo.out',
        },
        '-=0.12'
      )
      // Hold until the opening melody finishes (~1.85s), THEN lift & launch fireworks!
      .to({}, { duration: 0.55 })
      .to(overlayRef.current, {
        yPercent: -100,
        opacity: 0.92,
        duration: 0.58,
        ease: 'power4.inOut',
      });
  };

  return (
    <div
      ref={overlayRef}
      className="env-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`New Year ${year} envelope for ${recipientName}`}
    >
      <button type="button" className="dl-skip" onClick={handleOpen} disabled={opened}>
        Skip
      </button>

      <div className="env-stage">
        <p className="env-eyebrow env-entrance">New Year {year}</p>

        <button
          type="button"
          className="env-hit env-entrance"
          onClick={handleOpen}
          disabled={opened}
          aria-label={`Open New Year envelope for ${recipientName}`}
        >
          <div className="env-box">
            {/* Inner dark pocket lining */}
            <div className="env-back" />

            {/* Rising ivory & gold New Year letter */}
            <div className="env-letter">
              <span className="env-letter-year">{year}</span>
              <span className="env-letter-title">Happy New Year</span>
              <span className="env-letter-name">{recipientName}</span>
            </div>

            {/* Bottom & side envelope folds */}
            <div className="env-pocket">
              <div className="env-address">
                <span className="env-to">To {recipientName}</span>
                {senderName && <span className="env-from">From {senderName}</span>}
              </div>
            </div>

            {/* Top 3D triangular flap */}
            <div className="env-flap">
              <div className="env-flap-triangle" />
            </div>

            {/* Tactile gold wax seal */}
            <div className="env-seal" aria-hidden="true">
              <span className="env-seal-inner">’{shortYear}</span>
            </div>
          </div>
        </button>

        <p className="env-prompt env-entrance">Tap the gold seal to open</p>
      </div>
    </div>
  );
}

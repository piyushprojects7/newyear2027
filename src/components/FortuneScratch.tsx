import { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { RotateCcw } from 'lucide-react';
import { sound } from '../utils/sound';
import { vibrate } from '../utils/haptics';

interface FortuneScratchProps {
  recipientName: string;
  year: number;
}

const FORTUNES = [
  'An unplanned trip becomes the best memory of your entire year.',
  'The exact risk you keep overthinking pays off bigger than expected.',
  'A late-night conversation changes your whole direction for the better.',
  'You are going to laugh so hard with your favourite people it hurts.',
  'One random message this spring unlocks a door you forgot about.',
  'Better sleep, lighter mornings, and a lot more wins that feel earned.',
  'Your main-character song of the year hasn’t even dropped yet.',
  'Something you almost gave up on finally clicks into place.',
];

function seedIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % FORTUNES.length;
  }
  return Math.abs(hash) % FORTUNES.length;
}

export function FortuneScratch({ recipientName, year }: FortuneScratchProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scratchingRef = useRef(false);
  const revealedRef = useRef(false);

  const [fortuneIdx, setFortuneIdx] = useState(() => seedIndex(recipientName));
  const [revealed, setRevealed] = useState(false);

  const drawFoil = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.globalCompositeOperation = 'source-over';

    // Brushed metallic champagne-gold foil surface
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c89b44');
    grad.addColorStop(0.28, '#f6dfa4');
    grad.addColorStop(0.55, '#d4a348');
    grad.addColorStop(0.82, '#fae6b4');
    grad.addColorStop(1, '#b8862d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Fine brushed foil texture lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 0; y < h; y += 6) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y + (Math.random() - 0.5) * 4);
      ctx.stroke();
    }

    // Subtle embossed instruction label
    ctx.fillStyle = 'rgba(42, 27, 4, 0.72)';
    ctx.font = '600 17px "DM Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`Scratch to reveal your ${year} fortune`, w / 2, h / 2);

    revealedRef.current = false;
    setRevealed(false);
  }, [year]);

  useEffect(() => {
    drawFoil();
  }, [drawFoil, fortuneIdx]);

  const checkProgress = (canvas: HTMLCanvasElement) => {
    if (revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let cleared = 0;
    const stride = 24;
    let total = 0;
    for (let i = 3; i < img.length; i += 4 * stride) {
      total++;
      if (img[i] < 128) cleared++;
    }

    if (total > 0 && cleared / total > 0.42) {
      revealedRef.current = true;
      setRevealed(true);
      sound.unlock();
      sound.playSuccess();
      vibrate([12, 26, 14]);

      const rect = canvas.getBoundingClientRect();
      void confetti({
        particleCount: 55,
        spread: 68,
        origin: {
          x: (rect.left + rect.width / 2) / window.innerWidth,
          y: (rect.top + rect.height / 2) / window.innerHeight,
        },
        colors: ['#f4d082', '#fff4d6', '#fb7185', '#ffffff'],
        ticks: 150,
      });
    }
  };

  const scratchAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || revealedRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;

    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fill();
    sound.playScratch();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scratchingRef.current = true;
    sound.unlock();
    vibrate(6);
    scratchAt(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!scratchingRef.current) return;
    scratchAt(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    if (!scratchingRef.current) return;
    scratchingRef.current = false;
    if (canvasRef.current) checkProgress(canvasRef.current);
  };

  const handleNewFortune = () => {
    sound.unlock();
    sound.playShuffle();
    vibrate(8);
    setFortuneIdx((prev) => (prev + 1) % FORTUNES.length);
  };

  return (
    <section className="fortune-band" aria-labelledby="fortune-heading">
      <div className="container fortune-inner">
        <p className="section-index">Bonus card</p>
        <h2 id="fortune-heading" className="fortune-heading">
          Your {year} prediction, {recipientName}
        </h2>
        <p className="fortune-sub">
          Scratch the gold foil with your finger to see what’s coming.
        </p>

        <div className="scratch-wrap">
          <div className="scratch-secret" aria-live="polite">
            <span className="scratch-year">{year}</span>
            <p className="scratch-text">“{FORTUNES[fortuneIdx]}”</p>
          </div>

          <canvas
            ref={canvasRef}
            width={640}
            height={260}
            className={`scratch-canvas ${revealed ? 'scratch-canvas--revealed' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            aria-label="Gold foil scratch card"
          />
        </div>

        <button type="button" className="fortune-retry-btn" onClick={handleNewFortune}>
          <RotateCcw size={14} aria-hidden="true" />
          <span>Try another prediction</span>
        </button>
      </div>
    </section>
  );
}

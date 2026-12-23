import { useEffect, useState } from 'react';

interface SparkleItem {
  id: number;
  x: string;
  y: string;
  color: string;
  delay: string;
  scale: number;
}

interface SparklesTextProps {
  children: React.ReactNode;
  className?: string;
  count?: number;
  colors?: [string, string];
}

/**
 * Adapted from Magic UI `sparkles-text` using pure CSS keyframes + SVG stars
 * so it runs at 60fps with zero extra animation-library overhead.
 */
export function SparklesText({
  children,
  className = '',
  count = 8,
  colors = ['#f4d082', '#fb7185'],
}: SparklesTextProps) {
  const [sparkles, setSparkles] = useState<SparkleItem[]>([]);

  useEffect(() => {
    const generated: SparkleItem[] = Array.from({ length: count }, (_, i) => ({
      id: i,
      x: `${Math.round(4 + Math.random() * 92)}%`,
      y: `${Math.round(2 + Math.random() * 88)}%`,
      color: i % 2 === 0 ? colors[0] : colors[1],
      delay: `${(Math.random() * 2.2).toFixed(2)}s`,
      scale: Number((0.45 + Math.random() * 0.65).toFixed(2)),
    }));
    setSparkles(generated);
  }, [count, colors]);

  return (
    <span className={`sparkles-wrap ${className}`}>
      {sparkles.map((s) => (
        <svg
          key={s.id}
          className="sparkle-star"
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 21 21"
          style={{
            left: s.x,
            top: s.y,
            animationDelay: s.delay,
            transform: `translate(-50%, -50%) scale(${s.scale})`,
          }}
        >
          <path
            d="M9.825 0.844c.23-.629 1.12-.629 1.35 0l.687 1.876c.538 1.472.529 3.672 1.638 4.78s3.308 1.1 4.78 1.638l1.876.687c.63.23.63 1.12 0 1.35l-1.876.687c-1.472.538-3.672.529-4.78 1.638s-1.1 3.308-1.638 4.78l-.687 1.876c-.23.63-1.12.63-1.35 0l-.687-1.876c-.538-1.472-.529-3.672-1.638-4.78s-3.308-1.1-4.78-1.638l-1.876-.687c-.629-.23-.629-1.12 0-1.35l1.876-.687c1.472-.538 3.672-.529 4.78-1.638s1.1-3.308 1.638-4.78l.687-1.876z"
            fill={s.color}
          />
        </svg>
      ))}
      <span className="sparkles-text-content">{children}</span>
    </span>
  );
}

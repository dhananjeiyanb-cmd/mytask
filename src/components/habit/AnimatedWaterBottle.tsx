import React from 'react';

interface AnimatedWaterBottleProps {
  consumedMl: number;
  targetMl: number;
  size?: 'sm' | 'md' | 'lg';
}

export const AnimatedWaterBottle: React.FC<AnimatedWaterBottleProps> = ({
  consumedMl,
  targetMl,
  size = 'lg'
}) => {
  const safeTarget = Math.max(100, targetMl || 2500);
  const rawPct = Math.round((consumedMl / safeTarget) * 100);
  const clampedPct = Math.max(0, Math.min(100, (consumedMl / safeTarget) * 100));

  // Inner bottle body spans y = 42 to y = 212 (height 170)
  const bodyTop = 42;
  const bodyHeight = 170;
  const fillHeight = (clampedPct / 100) * bodyHeight;
  const waterY = bodyTop + bodyHeight - fillHeight;

  const dims =
    size === 'sm'
      ? { width: 72, height: 112 }
      : size === 'md'
      ? { width: 108, height: 168 }
      : { width: 148, height: 228 };

  const clipId = `bottle-clip-${size}-${Math.round(safeTarget)}`;

  return (
    <div className="flex flex-col items-center justify-center select-none">
      <div className="relative" style={{ width: dims.width, height: dims.height }}>
        <svg
          viewBox="0 0 140 228"
          width={dims.width}
          height={dims.height}
          role="img"
          aria-label={`Water intake ${consumedMl} of ${safeTarget} ml (${rawPct}%)`}
        >
          <defs>
            <clipPath id={clipId}>
              <path d="M46 28 L94 28 L94 42 C108 48 116 60 116 74 L116 196 C116 207 107 216 96 216 L44 216 C33 216 24 207 24 196 L24 74 C24 60 32 48 46 42 Z" />
            </clipPath>
            <linearGradient id="waterGradFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="55%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="waterSurface" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.9" />
              <stop offset="50%" stopColor="#bae6fd" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.85" />
            </linearGradient>
          </defs>

          {/* Bottle Cap */}
          <rect
            x="45"
            y="8"
            width="50"
            height="16"
            rx="5"
            className="fill-slate-700 dark:fill-slate-300"
          />
          <rect
            x="49"
            y="24"
            width="42"
            height="6"
            rx="2"
            className="fill-slate-400 dark:fill-slate-500"
          />

          {/* Glass Body Background */}
          <path
            d="M46 28 L94 28 L94 42 C108 48 116 60 116 74 L116 196 C116 207 107 216 96 216 L44 216 C33 216 24 207 24 196 L24 74 C24 60 32 48 46 42 Z"
            className="fill-slate-50 dark:fill-slate-800/80 stroke-slate-300 dark:stroke-slate-600"
            strokeWidth="3"
          />

          {/* Animated Water Level inside Clipped Bottle */}
          <g clipPath={`url(#${clipId})`}>
            <g
              style={{
                transform: `translateY(${waterY}px)`,
                transition: 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            >
              {/* Back gentle wave */}
              <path
                d="M0 6 Q 35 -4, 70 6 T 140 6 L 140 200 L 0 200 Z"
                fill="url(#waterSurface)"
                opacity="0.65"
              />
              {/* Main water body */}
              <path
                d="M0 10 Q 35 18, 70 10 T 140 10 L 140 200 L 0 200 Z"
                fill="url(#waterGradFill)"
              />
              {/* Subtle highlight bubbles when filled */}
              {clampedPct > 15 && (
                <>
                  <circle cx="48" cy="40" r="3" fill="#e0f2fe" opacity="0.45" />
                  <circle cx="88" cy="64" r="4" fill="#e0f2fe" opacity="0.35" />
                  <circle cx="66" cy="96" r="2.5" fill="#e0f2fe" opacity="0.4" />
                </>
              )}
            </g>
          </g>

          {/* Measurement Ticks */}
          {[25, 50, 75, 100].map((mark) => {
            const y = bodyTop + bodyHeight - (mark / 100) * bodyHeight;
            return (
              <g key={mark}>
                <line
                  x1="28"
                  y1={y}
                  x2={mark === 50 || mark === 100 ? 42 : 36}
                  y2={y}
                  className="stroke-slate-400/70 dark:stroke-slate-400/60"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {/* Glass Reflection Highlight */}
          <path
            d="M36 74 L36 194"
            stroke="#ffffff"
            strokeOpacity="0.45"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Center Percentage Readout */}
          <text
            x="70"
            y="134"
            textAnchor="middle"
            className={`font-bold tabular-nums ${
              clampedPct >= 52
                ? 'fill-white'
                : 'fill-slate-800 dark:fill-slate-100'
            }`}
            style={{ fontSize: size === 'sm' ? '24px' : '22px' }}
          >
            {rawPct}%
          </text>
        </svg>
      </div>
    </div>
  );
};

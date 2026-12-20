import React, { useRef, useState } from 'react';
import { Check, Clock } from 'lucide-react';

interface SwipeableRowProps {
  children: React.ReactNode;
  onSwipeRight?: () => void;
  onSwipeLeft?: () => void;
  rightLabel?: string;
  leftLabel?: string;
  className?: string;
}

const SWIPE_THRESHOLD = 76;
const MAX_OFFSET = 112;

export const SwipeableRow: React.FC<SwipeableRowProps> = ({
  children,
  onSwipeRight,
  onSwipeLeft,
  rightLabel = 'Done',
  leftLabel = 'Tomorrow',
  className = ''
}) => {
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const lockedDirRef = useRef<'x' | 'y' | null>(null);
  const triggeredHapticRef = useRef(false);
  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const canSwipeRight = Boolean(onSwipeRight);
  const canSwipeLeft = Boolean(onSwipeLeft);

  if (!canSwipeRight && !canSwipeLeft) {
    return <div className={className}>{children}</div>;
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('select, input, textarea')) return;
    const touch = e.touches[0];
    if (!touch) return;
    startXRef.current = touch.clientX;
    startYRef.current = touch.clientY;
    lockedDirRef.current = null;
    triggeredHapticRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (startXRef.current === null || startYRef.current === null) return;
    const touch = e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - startXRef.current;
    const dy = touch.clientY - startYRef.current;

    if (!lockedDirRef.current) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        lockedDirRef.current = 'x';
        setIsDragging(true);
      } else {
        lockedDirRef.current = 'y';
        return;
      }
    }

    if (lockedDirRef.current !== 'x') return;

    let clamped = dx;
    if (dx > 0 && !canSwipeRight) clamped = 0;
    if (dx < 0 && !canSwipeLeft) clamped = 0;
    clamped = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, clamped));
    setOffsetX(clamped);

    if (Math.abs(clamped) >= SWIPE_THRESHOLD && !triggeredHapticRef.current) {
      triggeredHapticRef.current = true;
      try {
        navigator.vibrate?.(12);
      } catch {}
    } else if (Math.abs(clamped) < SWIPE_THRESHOLD) {
      triggeredHapticRef.current = false;
    }
  };

  const handleTouchEnd = () => {
    if (lockedDirRef.current === 'x') {
      if (offsetX >= SWIPE_THRESHOLD && onSwipeRight) {
        onSwipeRight();
      } else if (offsetX <= -SWIPE_THRESHOLD && onSwipeLeft) {
        onSwipeLeft();
      }
    }
    startXRef.current = null;
    startYRef.current = null;
    lockedDirRef.current = null;
    triggeredHapticRef.current = false;
    setIsDragging(false);
    setOffsetX(0);
  };

  const showRightBg = offsetX > 12 && canSwipeRight;
  const showLeftBg = offsetX < -12 && canSwipeLeft;
  const readyRight = offsetX >= SWIPE_THRESHOLD;
  const readyLeft = offsetX <= -SWIPE_THRESHOLD;

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* Background reveal layers (only visible while dragging on touch) */}
      {(showRightBg || showLeftBg) && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 flex items-center px-4 text-xs font-bold tracking-wide transition-colors ${
            showRightBg
              ? readyRight
                ? 'bg-emerald-500 text-white justify-start'
                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 justify-start'
              : readyLeft
              ? 'bg-amber-500 text-white justify-end'
              : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 justify-end'
          }`}
        >
          {showRightBg ? (
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 stroke-[3]" />
              {rightLabel}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5">
              {leftLabel}
              <Clock className="w-4 h-4" />
            </span>
          )}
        </div>
      )}

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        style={
          offsetX !== 0
            ? {
                transform: `translate3d(${offsetX}px, 0, 0)`,
                transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              }
            : { transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)' }
        }
        className="relative bg-white dark:bg-[#0B0F1A]"
      >
        {children}
      </div>
    </div>
  );
};

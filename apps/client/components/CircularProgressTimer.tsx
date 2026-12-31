import React, { useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { cn } from '../utils/cn';
import { formatTimeRemaining, calculateTimerProgress } from '../utils/format';
import { expiryLevel, now } from '../utils/time';

interface CircularProgressTimerProps {
  expiresAt: string;
  /** When the running lifetime began: creation or the last extension. */
  startedAt?: string;
  totalDurationMs?: number;
  size?: 'sm' | 'md' | 'lg';
  onExpire?: () => void;
  className?: string;
}

const sizes = {
  sm: { svg: 24, stroke: 3, fontSize: 'text-xs' },
  md: { svg: 36, stroke: 4, fontSize: 'text-sm' },
  lg: { svg: 48, stroke: 5, fontSize: 'text-base' },
};

const CircularProgressTimer: React.FC<CircularProgressTimerProps> = ({
  expiresAt,
  startedAt,
  totalDurationMs,
  size = 'md',
  onExpire,
  className,
}) => {
  const { t } = useTranslation();
  const [timeLeft, setTimeLeft] = useState(() => {
    const diff = new Date(expiresAt).getTime() - now();
    return diff > 0 ? diff : 0;
  });

  const [progress, setProgress] = useState(() =>
    calculateTimerProgress(expiresAt, startedAt, totalDurationMs)
  );

  // A new function on every render must not start the countdown again.
  const expired = useRef(onExpire);
  useEffect(() => {
    expired.current = onExpire;
  });

  useEffect(() => {
    const updateTimer = () => {
      const diff = new Date(expiresAt).getTime() - now();
      if (diff <= 0) {
        setTimeLeft(0);
        setProgress(0);
        expired.current?.();
        return false;
      }
      setTimeLeft(diff);
      setProgress(calculateTimerProgress(expiresAt, startedAt, totalDurationMs));
      return true;
    };

    // Initial update
    if (!updateTimer()) return;

    const timer = setInterval(() => {
      if (!updateTimer()) {
        clearInterval(timer);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt, startedAt, totalDurationMs]);

  const { svg: svgSize, stroke: strokeWidth, fontSize } = sizes[size];
  const radius = (svgSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  const level = expiryLevel(timeLeft);
  const isCritical = level === 'red';
  const progressColor = { red: 'stroke-red-600', amber: 'stroke-amber-600', neutral: 'stroke-blue-600' }[level];

  return (
    <div className={cn('inline-flex items-center gap-2 shrink-0', className)}>
      <svg
        width={svgSize}
        height={svgSize}
        className="transform -rotate-90 max-sm:hidden"
        aria-hidden
      >
        {/* Background circle */}
        <circle
          cx={svgSize / 2}
          cy={svgSize / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-line"
        />
        {/* Progress circle */}
        <circle
          cx={svgSize / 2}
          cy={svgSize / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          className={cn(
            'transition-all duration-1000 ease-linear',
            progressColor,
            isCritical && 'animate-pulse'
          )}
        />
      </svg>
      {/* Next to the ring. Not announced every second: the label says when it ends. */}
      <span
        role="timer"
        aria-label={t('timer.expiresAt', { date: dayjs(expiresAt).format(t('timer.dateTime')) })}
        className={cn(
          'font-mono font-medium whitespace-nowrap',
          fontSize,
          { red: 'text-danger-fg', amber: 'text-warn-fg', neutral: 'text-fg-soft' }[level],
        )}
      >
        {formatTimeRemaining(timeLeft, true)}
      </span>
    </div>
  );
};

export default CircularProgressTimer;

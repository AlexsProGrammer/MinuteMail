import React, { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { cn } from '../utils/cn';
import { formatTimeRemaining } from '../utils/format';
import { expiryLevel, now } from '../utils/time';

const levelColor = { red: 'text-danger-fg', amber: 'text-warn-fg', neutral: 'text-fg-muted' };

interface TimerProps {
  expiresAt: string;
  onExpire?: () => void;
  className?: string;
  showFull?: boolean;
  variant?: 'default' | 'plain';
  /** Colours the plain variant by how soon it ends. */
  byLevel?: boolean;
}

const Timer: React.FC<TimerProps> = ({ 
  expiresAt, 
  onExpire, 
  className,
  showFull = false,
  variant = 'default',
  byLevel = false
}) => {
  const { t } = useTranslation();
  const calculateTimeLeft = () => {
    const difference = new Date(expiresAt).getTime() - now();
    return difference > 0 ? difference : 0;
  };

  const [timeLeft, setTimeLeft] = useState(calculateTimeLeft());
  // A new function on every render must not start the countdown again.
  const expired = useRef(onExpire);
  useEffect(() => {
    expired.current = onExpire;
  });

  useEffect(() => {
    // Immediate check
    const initialTime = calculateTimeLeft();
    setTimeLeft(initialTime);
    
    if (initialTime <= 0) {
      expired.current?.();
      return;
    }

    const timer = setInterval(() => {
      const remaining = calculateTimeLeft();
      setTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(timer);
        expired.current?.();
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [expiresAt]);

  const isUrgent = timeLeft < 60000; // Less than 1 minute

  if (variant === 'plain') {
    return (
      <span
        role="timer"
        aria-label={t('timer.expiresAt', { date: dayjs(expiresAt).format(t('timer.dateTime')) })}
        className={cn(className, byLevel && levelColor[expiryLevel(timeLeft)])}
      >
        {formatTimeRemaining(timeLeft, showFull)}
      </span>
    );
  }

  return (
    <div className={cn(
      "flex items-center space-x-2 text-sm font-mono font-medium px-3 py-1.5 rounded-full bg-muted text-fg-soft",
      isUrgent && "bg-red-50 text-danger-fg animate-pulse",
      className
    )}>
      <Clock className="h-4 w-4" aria-hidden />
      <span role="timer" aria-label={t('timer.expiresAt', { date: dayjs(expiresAt).format(t('timer.dateTime')) })}>{formatTimeRemaining(timeLeft, showFull)}</span>
    </div>
  );
};

export default Timer;

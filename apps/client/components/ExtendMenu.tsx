import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { ExtendDuration } from '../types';
import { now } from '../utils/time';
import Button from './Button';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OPTIONS: { value: ExtendDuration; label: string; ms: number }[] = [
  { value: '10min', label: '+10 min', ms: 10 * MINUTE },
  { value: '1hour', label: '+1 hour', ms: 60 * MINUTE },
  { value: '1day', label: '+1 day', ms: DAY },
  { value: '1week', label: '+1 week', ms: 7 * DAY },
  { value: '1month', label: '+1 month', ms: 30 * DAY },
];
const WIDTH = 224;
const HEIGHT = 300;

interface ExtendMenuProps {
  expiresAt: string;
  onExtend: (duration: ExtendDuration) => void;
  title?: string;
  /** Without it, only the icon is shown. */
  label?: string;
}

/** The ways to give an address more time, for the dashboard and the inbox. */
const ExtendMenu: React.FC<ExtendMenuProps> = ({ expiresAt, onExtend, title = 'Extend time', label }) => {
  // Set while open: where to show the menu. Fixed, so that no table cuts it off.
  const [position, setPosition] = useState<React.CSSProperties | null>(null);
  const { user } = useAuth();
  const { mailEnabled } = useConfig();
  // The server applies the limits; this only explains them.
  const limited = mailEnabled && !!user && !user.emailVerified;

  useEffect(() => {
    if (!position) return;
    const close = () => setPosition(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [position]);

  const toggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (position) return setPosition(null);
    const box = event.currentTarget.getBoundingClientRect();
    const left = Math.max(8, Math.min(box.left, window.innerWidth - WIDTH - 8));
    setPosition(
      box.bottom + HEIGHT > window.innerHeight && box.top > HEIGHT
        ? { left, bottom: window.innerHeight - box.top + 4 }
        : { left, top: box.bottom + 4 },
    );
  };

  const current = now();
  const from = Math.max(new Date(expiresAt).getTime(), current);
  const latest = current + (limited ? DAY : 90 * DAY);
  const tooLong = (ms: number) => from + ms > latest;

  return (
    <span className="inline-block">
      <Button variant="ghost" size="sm" onClick={toggle} title={title} aria-expanded={!!position}>
        <Clock className={`h-4 w-4 ${label ? 'mr-1.5' : 'text-blue-600'}`} />
        {label}
        <ChevronDown className="h-3 w-3 ml-1" />
      </Button>
      {position && (
        <>
          <span className="fixed inset-0 z-10" onClick={() => setPosition(null)} />
          <span
            style={{ ...position, width: WIDTH }}
            className="fixed block text-left bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20"
          >
            {limited ? (
              <span className="block px-4 py-2 text-xs text-amber-700 border-b border-slate-100">
                Until your email address is verified, an address lasts 24 hours at most.{' '}
                <Link to="/settings" className="font-medium underline">Verify now</Link>
              </span>
            ) : (
              OPTIONS.some((option) => tooLong(option.ms)) && (
                <span className="block px-4 py-2 text-xs text-slate-500 border-b border-slate-100">
                  An address lasts 90 days from now at most.
                </span>
              )
            )}
            {OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                disabled={tooLong(option.ms)}
                onClick={() => {
                  onExtend(option.value);
                  setPosition(null);
                }}
                className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:text-slate-400 disabled:hover:bg-transparent transition-colors"
              >
                {option.label}
              </button>
            ))}
          </span>
        </>
      )}
    </span>
  );
};

export default ExtendMenu;

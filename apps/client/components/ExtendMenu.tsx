import React, { useEffect, useRef, useState } from 'react';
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
  /** Says which address it is for, where there are several. */
  ariaLabel?: string;
  /** Without it, only the icon is shown. */
  label?: string;
}

/** The ways to give an address more time, for the dashboard and the inbox. */
const ExtendMenu: React.FC<ExtendMenuProps> = ({ expiresAt, onExtend, title = 'Extend time', ariaLabel, label }) => {
  // Set while open: where to show the menu. Fixed, so that no table cuts it off.
  const [position, setPosition] = useState<React.CSSProperties | null>(null);
  const { user } = useAuth();
  const { mailEnabled } = useConfig();
  // The server applies the limits; this only explains them.
  const limited = mailEnabled && !!user && !user.emailVerified;

  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLSpanElement>(null);
  const options = () => [...(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
  const closeAndReturn = () => {
    setPosition(null);
    trigger.current?.focus();
  };

  useEffect(() => {
    if (!position) return;
    options()[0]?.focus({ preventScroll: true });
    const close = () => setPosition(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return closeAndReturn();
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      const items = options();
      if (!items.length || (!step && e.key !== 'Home' && e.key !== 'End')) return;
      e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (at + step! + items.length) % items.length;
      items[next].focus();
    };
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
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        onClick={toggle}
        title={title}
        aria-label={ariaLabel ?? (label ? undefined : title)}
        aria-expanded={!!position}
      >
        <Clock aria-hidden className={`h-4 w-4 ${label ? 'mr-1.5' : 'text-blue-600'}`} />
        {label}
        <ChevronDown className="h-3 w-3 ml-1" aria-hidden />
      </Button>
      {position && (
        <>
          <span className="fixed inset-0 z-10" onClick={() => setPosition(null)} />
          <span
            ref={menu}
            // Tabbing out of the menu closes it.
            onBlur={(e) => {
              if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setPosition(null);
            }}
            style={{ ...position, width: WIDTH }}
            className="fixed block text-left bg-white border border-slate-200 rounded-lg shadow-lg py-1 z-20"
          >
            {limited ? (
              <span className="block px-4 py-2 text-xs text-amber-800 border-b border-slate-100">
                Until your email address is verified, an address lasts 24 hours at most.{' '}
                <Link to="/settings" className="font-medium underline">Verify now</Link>
              </span>
            ) : (
              OPTIONS.some((option) => tooLong(option.ms)) && (
                <span className="block px-4 py-2 text-xs text-slate-600 border-b border-slate-100">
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
                  closeAndReturn();
                }}
                className="block w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 disabled:text-slate-500 disabled:hover:bg-transparent transition-colors"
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

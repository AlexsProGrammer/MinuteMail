import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { ExtendDuration } from '../types';
import { now } from '../utils/time';
import Button from './Button';
import { useTranslation } from 'react-i18next';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OPTIONS: { value: ExtendDuration; ms: number }[] = [
  { value: '10min', ms: 10 * MINUTE },
  { value: '1hour', ms: 60 * MINUTE },
  { value: '1day', ms: DAY },
  { value: '1week', ms: 7 * DAY },
  { value: '1month', ms: 30 * DAY },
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
const ExtendMenu: React.FC<ExtendMenuProps> = ({ expiresAt, onExtend, title, ariaLabel, label }) => {
  const { t } = useTranslation();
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
        title={title ?? t('alias.extend')}
        aria-label={ariaLabel ?? (label ? undefined : (title ?? t('alias.extend')))}
        aria-expanded={!!position}
      >
        <Clock aria-hidden className={`h-4 w-4 ${label ? 'mr-1.5' : 'text-link'}`} />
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
            className="fixed block text-left bg-surface border border-line rounded-lg shadow-lg py-1 z-20"
          >
            {limited ? (
              <span className="block px-4 py-2 text-xs text-warn-fg border-b border-line-soft">
                {t('common.unverifiedLimit')}{' '}
                <Link to="/settings" className="font-medium underline">{t('common.verifyNow')}</Link>
              </span>
            ) : (
              OPTIONS.some((option) => tooLong(option.ms)) && (
                <span className="block px-4 py-2 text-xs text-fg-muted border-b border-line-soft">
                  {t('extend.max')}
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
                className="block w-full px-4 py-2 text-left text-sm text-fg-soft hover:bg-muted disabled:text-fg-muted disabled:hover:bg-transparent transition-colors"
              >
                {t(`extend.${option.value}`)}
              </button>
            ))}
          </span>
        </>
      )}
    </span>
  );
};

export default ExtendMenu;

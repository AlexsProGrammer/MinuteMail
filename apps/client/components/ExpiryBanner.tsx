import React, { useEffect, useRef, useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { now, roughly } from '../utils/time';
import Button from './Button';
import { useTranslation } from 'react-i18next';

interface ExpiryBannerProps {
  expiresAt: string;
  onRestore: () => void;
  onCreate: () => void;
  isCreating?: boolean;
  /** The grace period ended while the page was open. */
  onGone: () => void;
}

const ExpiryBanner: React.FC<ExpiryBannerProps> = ({ expiresAt, onRestore, onCreate, isCreating, onGone }) => {
  const { t } = useTranslation();
  const { aliasGraceHours } = useConfig();
  const end = new Date(expiresAt).getTime() + aliasGraceHours * 3_600_000;
  const [left, setLeft] = useState(() => end - now());

  // A new function on every render must not start the interval again.
  const gone = useRef(onGone);
  useEffect(() => {
    gone.current = onGone;
  });

  useEffect(() => {
    setLeft(end - now());
    const timer = setInterval(() => {
      setLeft(end - now());
      if (end <= now()) {
        clearInterval(timer);
        gone.current();
      }
    }, 10_000);
    return () => clearInterval(timer);
  }, [end]);

  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 p-4 rounded-lg border border-amber-200 bg-amber-50">
      <p className="flex-1 text-sm text-warn-fg">
        <strong>{t('banner.expired')}</strong> {t('banner.deletedIn', { time: roughly(left) })}
      </p>
      <Button size="sm" onClick={onRestore}>
        {t('banner.restore')}
      </Button>
      <Button size="sm" variant="outline" onClick={onCreate} isLoading={isCreating}>
        {t('banner.create')}
      </Button>
    </div>
  );
};

export default ExpiryBanner;

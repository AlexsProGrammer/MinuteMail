import React, { useEffect, useRef, useState } from 'react';
import { useConfig } from '../context/ConfigContext';
import { now, roughly } from '../utils/time';
import Button from './Button';

interface ExpiryBannerProps {
  expiresAt: string;
  onRestore: () => void;
  onCreate: () => void;
  isCreating?: boolean;
  /** The grace period ended while the page was open. */
  onGone: () => void;
}

const ExpiryBanner: React.FC<ExpiryBannerProps> = ({ expiresAt, onRestore, onCreate, isCreating, onGone }) => {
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
      <p className="flex-1 text-sm text-amber-900">
        <strong>This address expired.</strong> Emails will be deleted in {roughly(left)}.
      </p>
      <Button size="sm" onClick={onRestore}>
        Restore for 1 hour
      </Button>
      <Button size="sm" variant="outline" onClick={onCreate} isLoading={isCreating}>
        Create new address
      </Button>
    </div>
  );
};

export default ExpiryBanner;

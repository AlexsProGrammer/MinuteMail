import React from 'react';
import { BadgeCheck, CircleHelp, ShieldAlert, ShieldQuestion } from 'lucide-react';
import { AuthResult } from '../types';
import { senderVerdict, Verdict } from '../utils/sender-verdict';
import { cn } from '../utils/cn';
import { useTranslation } from 'react-i18next';

const LOOK: Record<Verdict['kind'], { icon: React.ElementType; className: string }> = {
  confirmed: { icon: BadgeCheck, className: 'text-ok-fg' },
  partly: { icon: ShieldQuestion, className: 'text-fg-soft' },
  // A warning gets a line of its own.
  failed: { icon: ShieldAlert, className: 'mt-2 w-full rounded bg-amber-50 px-3 py-2 text-warn-fg' },
  unknown: { icon: CircleHelp, className: 'text-fg-muted' },
};

const SenderVerdict: React.FC<{ result: AuthResult | null }> = ({ result }) => {
  // Renders again when the language changes.
  useTranslation();
  const { kind, text } = senderVerdict(result);
  const { icon: Icon, className } = LOOK[kind];
  return (
    <p data-sender-check className={cn('flex min-w-0 items-start gap-1.5', className)}>
      <Icon className="h-4 w-4 mt-0.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{text}</span>
    </p>
  );
};

export default SenderVerdict;

import React from 'react';
import { CheckCircle2, Clock, ExternalLink, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import { Alias, ExtendDuration } from '../types';
import { isExpired, now, roughly } from '../utils/time';
import Button from './Button';
import CopyButton from './CopyButton';
import ExtendMenu from './ExtendMenu';
import Timer from './Timer';

/** What a row of the table and a card show alike. */
export interface AliasItemProps {
  alias: Alias;
  graceHours: number;
  onOpen: () => void;
  onTogglePause: () => void;
  onExtend: (duration: ExtendDuration) => void;
  onDelete: () => void;
  onExpire: () => void;
  onSaveNote: (note: string) => void;
}

const badge = 'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium';

export const AliasAddress: React.FC<Pick<AliasItemProps, 'alias' | 'onOpen'>> = ({ alias, onOpen }) => (
  <div className="flex items-center gap-1 min-w-0">
    <button type="button" onClick={onOpen} className="flex min-w-0 items-center text-left hover:text-blue-700 group">
      <span className="group-hover:underline min-w-0 break-all">{alias.address}</span>
      {(alias.unreadCount ?? 0) > 0 && (
        <span className="ml-2 shrink-0 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-xs font-bold bg-blue-600 text-white">
          {alias.unreadCount}
          <span className="sr-only"> unread</span>
        </span>
      )}
      <ExternalLink className="h-3 w-3 ml-2 shrink-0 opacity-50" aria-hidden />
    </button>
    <CopyButton text={alias.address} title="Copy address" />
  </div>
);

export const AliasTime: React.FC<Pick<AliasItemProps, 'alias' | 'graceHours' | 'onExpire'>> = ({
  alias,
  graceHours,
  onExpire,
}) =>
  isExpired(alias.expiresAt) ? (
    <span className="text-sm text-slate-600">
      Deleted in {roughly(new Date(alias.expiresAt).getTime() + graceHours * 3_600_000 - now())}
    </span>
  ) : (
    <Timer
      expiresAt={alias.expiresAt}
      onExpire={onExpire}
      showFull={true}
      variant="plain"
      byLevel
      className="font-mono text-sm"
    />
  );

/** Text and icon: never told by colour alone. */
export const AliasStatus: React.FC<{ alias: Alias }> = ({ alias }) =>
  isExpired(alias.expiresAt) ? (
    <span className={`${badge} bg-red-100 text-red-800`}>
      <Clock className="h-3 w-3" aria-hidden />
      Expired
    </span>
  ) : alias.isPaused ? (
    <span className={`${badge} bg-amber-100 text-amber-800`}>
      <PauseCircle className="h-3 w-3" aria-hidden />
      Paused
    </span>
  ) : (
    <span className={`${badge} bg-green-100 text-green-800`}>
      <CheckCircle2 className="h-3 w-3" aria-hidden />
      Active
    </span>
  );

export const AliasButtons: React.FC<Pick<AliasItemProps, 'alias' | 'onTogglePause' | 'onExtend' | 'onDelete'>> = ({
  alias,
  onTogglePause,
  onExtend,
  onDelete,
}) => {
  const expired = isExpired(alias.expiresAt);
  return (
    <>
      {!expired && (
        <Button
          variant="ghost"
          size="sm"
          title={alias.isPaused ? 'Resume' : 'Pause'}
          aria-label={`${alias.isPaused ? 'Resume' : 'Pause'} ${alias.address}`}
          onClick={onTogglePause}
          className={alias.isPaused ? 'text-green-700' : 'text-amber-700'}
        >
          {alias.isPaused ? <PlayCircle className="h-4 w-4" aria-hidden /> : <PauseCircle className="h-4 w-4" aria-hidden />}
        </Button>
      )}
      <ExtendMenu
        expiresAt={alias.expiresAt}
        onExtend={onExtend}
        title={expired ? 'Restore' : 'Extend time'}
        ariaLabel={`${expired ? 'Restore' : 'Extend time of'} ${alias.address}`}
      />
      <Button
        variant="ghost"
        size="sm"
        title="Delete"
        aria-label={`Delete ${alias.address}`}
        className="text-slate-500 hover:text-red-700"
        onClick={onDelete}
      >
        <Trash2 className="h-4 w-4" aria-hidden />
      </Button>
    </>
  );
};

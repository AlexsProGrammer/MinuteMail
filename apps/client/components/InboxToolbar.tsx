import React, { useState } from 'react';
import { 
  Trash2, 
  Download, 
  RefreshCw, 
  PauseCircle, 
  PlayCircle,
  MoreVertical,
  Keyboard,
  AlertCircle,
} from 'lucide-react';
import { cn } from '../utils/cn';
import Button from './Button';
import CopyButton from './CopyButton';
import ExtendMenu from './ExtendMenu';
import NoteEditor from './NoteEditor';
import CircularProgressTimer from './CircularProgressTimer';
import { ExtendDuration } from '../types';
import { useTranslation } from 'react-i18next';

interface InboxToolbarProps {
  aliasAddress: string;
  note?: string | null;
  onSaveNote: (note: string) => void;
  expiresAt: string;
  lifetimeStartedAt?: string;
  isPaused?: boolean;
  isFull?: boolean;
  selectedCount?: number;
  isLive?: boolean;
  unreadCount?: number;
  isDownloading?: boolean;
  onRefresh: () => void;
  onDelete: () => void;
  onDownload: () => void;
  onExtend: (duration: ExtendDuration) => void;
  onTogglePause: () => void;
  onExpire?: () => void;
  onShortcuts?: () => void;
  isLoading?: boolean;
}

const InboxToolbar: React.FC<InboxToolbarProps> = ({
  aliasAddress,
  note,
  onSaveNote,
  expiresAt,
  lifetimeStartedAt,
  isPaused = false,
  isFull = false,
  selectedCount = 0,
  isLive = false,
  unreadCount = 0,
  isDownloading = false,
  onRefresh,
  onDelete,
  onDownload,
  onExtend,
  onTogglePause,
  onExpire,
  onShortcuts,
  isLoading = false,
}) => {
  const { t } = useTranslation();
  // Below 640 px only the address, the copy button and the time are shown at first.
  const [menuOpen, setMenuOpen] = useState(false);
  const inMenu = !menuOpen && 'max-sm:hidden';
  const badge = 'inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium';

  return (
    <div className="bg-surface border border-line rounded-lg shadow-xs shrink-0">
      {/* Top row: Email address and timer */}
      <div className="flex items-center justify-between gap-2 p-2 sm:p-4 sm:border-b border-line-soft">
        <div className="flex flex-col space-y-1 min-w-0">
          <span className="text-xs text-fg-muted font-medium uppercase tracking-wider max-sm:sr-only">
            {t('toolbar.label')}
          </span>
          <div className={cn(inMenu)}>
            <NoteEditor note={note} onSave={onSaveNote} />
          </div>
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <h1
              title={aliasAddress}
              className="min-w-0 truncate text-sm sm:text-xl font-bold text-fg tracking-tight font-mono"
            >
              {aliasAddress}
            </h1>
            <CopyButton text={aliasAddress} />
          </div>
          <div className="flex flex-wrap items-center gap-2 empty:hidden">
            {unreadCount > 0 && (
              <span className={cn(badge, 'bg-blue-100 text-info-fg', inMenu)}>{t('toolbar.unread', { count: unreadCount })}</span>
            )}
            {isPaused && (
              <span className={cn(badge, 'bg-amber-100 text-warn-fg')}>
                <PauseCircle className="h-3 w-3" aria-hidden />
                {t('common.paused')}
              </span>
            )}
            {isFull && (
              <span
                className={cn(badge, 'bg-red-100 text-danger-fg')}
                title={t('toolbar.fullHint')}
              >
                <AlertCircle className="h-3 w-3" aria-hidden />
                {t('toolbar.full')}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <CircularProgressTimer
            expiresAt={expiresAt}
            startedAt={lifetimeStartedAt}
            onExpire={onExpire}
            size="md"
          />
          <Button
            variant="ghost"
            size="sm"
            className="sm:hidden px-2"
            aria-label={t('toolbar.actions')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreVertical className="h-5 w-5" aria-hidden />
          </Button>
        </div>
      </div>

      {/* Bottom row: Action buttons */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 p-2 sm:p-3 bg-page/50',
          !menuOpen && selectedCount === 0 && 'max-sm:hidden',
        )}
      >
        {/* Selection actions */}
        {selectedCount > 0 && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDelete}
              className="text-danger-fg hover:text-danger-fg hover:bg-red-50"
              title={t('toolbar.deleteSelected', { count: selectedCount })}
              aria-label={t('toolbar.deleteCount', { count: selectedCount })}
            >
              <Trash2 className="h-4 w-4 mr-1.5" aria-hidden />
              {t('toolbar.deleteCount', { count: selectedCount })}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onDownload}
              isLoading={isDownloading}
              title={t('toolbar.downloadSelected', { count: selectedCount })}
              aria-label={t('toolbar.downloadSelected', { count: selectedCount })}
            >
              <Download className="h-4 w-4 mr-1.5" aria-hidden />
              {t('common.download')}
            </Button>
            <div aria-hidden className="w-px h-5 bg-line-strong mx-1" />
          </>
        )}

        {/* Refresh */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onRefresh}
          disabled={isLoading}
          title={t('toolbar.refreshTitle')}
        >
          <RefreshCw aria-hidden className={`h-4 w-4 mr-1.5 ${isLoading ? 'animate-spin' : ''}`} />
          {t('toolbar.refresh')}
        </Button>
        <span role="status" className="flex items-center gap-1.5 text-xs text-fg-muted">
          <span aria-hidden className={`h-2 w-2 rounded-full ${isLive ? 'bg-green-600' : 'bg-amber-500'}`} />
          {isLive ? t('toolbar.live') : t('toolbar.connecting')}
        </span>

        {/* Pause/Resume */}
        <Button
          variant="ghost"
          size="sm"
          onClick={onTogglePause}
          className={isPaused ? 'text-ok-fg hover:text-ok-fg' : 'text-warn-fg hover:text-warn-fg'}
          title={isPaused ? t('toolbar.resumeHint') : t('toolbar.pauseHint')}
        >
          {isPaused ? (
            <>
              <PlayCircle className="h-4 w-4 mr-1.5" aria-hidden />
              {t('common.resume')}
            </>
          ) : (
            <>
              <PauseCircle className="h-4 w-4 mr-1.5" aria-hidden />
              {t('common.pause')}
            </>
          )}
        </Button>

        <ExtendMenu expiresAt={expiresAt} onExtend={onExtend} label={t('extend.button')} />

        {onShortcuts && (
          <Button variant="ghost" size="sm" className="ml-auto pointer-coarse:hidden max-sm:hidden" onClick={onShortcuts} title={t('toolbar.shortcuts')} aria-label={t('toolbar.shortcuts')}>
            <Keyboard className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
};

export default InboxToolbar;

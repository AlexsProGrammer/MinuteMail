import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatBytes } from '../utils/format';
import { Mail, MailOpen, Trash2, Download, Paperclip } from 'lucide-react';
import { Email } from '../types';
import { cn } from '../utils/cn';
import CopyCodeButton from './CopyCodeButton';
import LoadError from './LoadError';
import Button from './Button';
import EmptyState from './EmptyState';
import Spinner from './Spinner';
import { parseSender } from '../utils/sender';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';

interface EmailListProps {
  emails: Email[];
  selectedIds: Set<string>;
  onSelect: (id: string, isSelected: boolean) => void;
  onSelectAll: (selectAll: boolean) => void;
  onEmailClick: (email: Email) => void;
  onDelete: (id: string) => void;
  /** The code of an email was copied. */
  onCodeCopied?: (id: string) => void;
  /** Arrived while the list was shown: they fade in. */
  freshIds?: Set<string>;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  activeEmailId?: string;
  isLoading?: boolean;
  /** A search or a filter is on. */
  isFiltered?: boolean;
  error?: string | null;
  onRetry: () => void;
}

/** Renders again every minute, for the relative times. */
function useEveryMinute() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 60_000);
    return () => clearInterval(timer);
  }, []);
}

/** A native checkbox; "indeterminate" shows a dash and can only be set from a script. */
const Checkbox: React.FC<{
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, indeterminate = false, onChange }) => {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <label className="flex shrink-0 cursor-pointer items-center justify-center max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11 p-1">
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-5 w-5 cursor-pointer accent-blue-600"
      />
    </label>
  );
};

const Header = () => {
  const { t } = useTranslation();
  return (
    <div className="p-4 border-b bg-page/50">
      <h2 className="font-semibold text-sm uppercase tracking-wider text-fg-muted">{t('list.messages')}</h2>
    </div>
  );
};

/** New entries on top must not move what a scrolled list shows. */
function useStableScroll(emails: Email[]) {
  const ref = useRef<HTMLDivElement>(null);
  const before = useRef({ ids: new Set<string>(), first: '', height: 0 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { ids, first, height } = before.current;
    const prepended = emails.length > 0 && !ids.has(emails[0].id) && emails.some((email) => email.id === first);
    if (prepended && element.scrollTop > 0) element.scrollTop += element.scrollHeight - height;
    before.current = {
      ids: new Set(emails.map((email) => email.id)),
      first: emails[0]?.id ?? '',
      height: element.scrollHeight,
    };
  });
  return ref;
}

const EmailList: React.FC<EmailListProps> = ({
  emails,
  selectedIds,
  onSelect,
  onSelectAll,
  onEmailClick,
  onDelete,
  onCodeCopied,
  freshIds,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  activeEmailId,
  isLoading = false,
  isFiltered = false,
  error,
  onRetry,
}) => {
  const { t } = useTranslation();
  const allSelected = emails.length > 0 && selectedIds.size === emails.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < emails.length;
  const scrollRef = useStableScroll(emails);
  useEveryMinute();

  if (isLoading) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <Header />
        <Spinner label={t('list.loading')} className="flex-1 items-center p-8" />
      </div>
    );
  }

  if (error && emails.length === 0) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <Header />
        <div className="flex-1 flex items-center justify-center">
          <LoadError message={error} onRetry={onRetry} />
        </div>
      </div>
    );
  }

  if (emails.length === 0 && !hasMore && isFiltered) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <Header />
        <EmptyState icon={Mail} title={t('list.noMatch')} className="flex-1 justify-center">
          <p className="text-xs mt-1">{t('list.changeSearch')}</p>
        </EmptyState>
      </div>
    );
  }

  if (emails.length === 0 && !hasMore) {
    return (
      <div className="flex flex-col h-full min-h-0">
        <Header />
        <EmptyState icon={Mail} title={t('list.waiting')} className="flex-1 justify-center">
          <p className="text-xs mt-1">{t('list.willAppear')}</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header with select all */}
      <div className="p-2 border-b bg-page/50 flex items-center gap-2">
        <Checkbox
          label={hasMore ? t('list.selectAllLoaded') : t('list.selectAll')}
          checked={allSelected}
          indeterminate={someSelected}
          onChange={() => onSelectAll(!allSelected)}
        />
        <h2 className="sr-only">{t('list.messages')}</h2>
        <span className="text-sm text-fg-muted">
          {selectedIds.size === 0
            ? t(hasMore ? 'list.countMore' : 'list.count', { count: emails.length })
            : allSelected && hasMore
              ? t('list.allSelected', { count: selectedIds.size })
              : t('list.selected', { count: selectedIds.size })}
        </span>
      </div>

      {/* The list is from before the failed refresh */}
      {error && (
        <div role="alert" className="flex items-center justify-between px-3 py-2 text-xs bg-red-50 text-danger-fg">
          <span>{error}</span>
          <button onClick={onRetry} className="font-medium underline ml-2">{t('common.tryAgain')}</button>
        </div>
      )}

      {/* Email list */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto [overflow-anchor:none]">
        <ul aria-label={t('list.messages')} className="divide-y divide-line-soft">
          {emails.map((email) => {
            const isSelected = selectedIds.has(email.id);
            const isActive = activeEmailId === email.id;
            const isUnread = !email.isRead;
            const sender = parseSender(email.sender);
            const from = sender.name || sender.address;
            const subject = email.subject || t('common.noSubject');

            return (
              <li
                key={email.id}
                data-email-id={email.id}
                className={cn(
                  'group flex items-start gap-1 px-2 transition-colors',
                  isActive ? 'bg-blue-50' : 'hover:bg-page',
                  isUnread && 'bg-blue-50/30',
                  freshIds?.has(email.id) && 'animate-in fade-in duration-700',
                )}
              >
                <div className="pt-2">
                  <Checkbox
                    label={t('list.select', { from, subject })}
                    checked={isSelected}
                    onChange={(checked) => onSelect(email.id, checked)}
                  />
                </div>

                <div className="min-w-0 flex-1">
                <button
                  type="button"
                  data-open
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => onEmailClick(email)}
                  className="flex w-full min-w-0 items-start gap-2 py-3 text-left"
                >
                  <span className="shrink-0 mt-0.5">
                    {isUnread ? (
                      <Mail className="h-4 w-4 text-link" role="img" aria-label={t('common.unread')} />
                    ) : (
                      <MailOpen className="h-4 w-4 text-fg-muted" aria-hidden />
                    )}
                  </span>
                  <span className="block flex-1 min-w-0">
                    <span className="flex items-baseline justify-between mb-0.5 max-sm:flex-col max-sm:items-stretch">
                      <span
                        className={cn('text-sm truncate', isUnread ? 'font-semibold text-fg' : 'text-fg-soft')}
                      >
                        {from}
                      </span>
                      <span className="text-xs text-fg-muted sm:ml-2 shrink-0">
                        {dayjs(email.receivedAt).fromNow()}
                      </span>
                    </span>
                    <span
                      data-subject
                      className={cn('block text-sm truncate', isUnread ? 'text-fg' : 'text-fg-muted')}
                    >
                      {subject}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-fg-muted">
                      {(email.sizeBytes ?? 0) > 0 && <span>{formatBytes(email.sizeBytes!)}</span>}
                      {!!email.attachmentCount && (
                        <span className="flex items-center gap-0.5">
                          <Paperclip className="h-3 w-3" aria-hidden />
                          {email.attachmentCount}
                          <span className="sr-only">{t('list.attachment', { count: email.attachmentCount })}</span>
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                {email.code && (
                  <CopyCodeButton code={email.code} onCopied={() => onCodeCopied?.(email.id)} className="mb-2 ml-6" />
                )}
                </div>

                {/* Hidden only where a pointer can hover and reveal them. */}
                <div className="shrink-0 self-center flex items-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 max-lg:opacity-100 max-sm:flex-col">
                  <a
                    href={`/api/emails/${email.id}/download`}
                    download
                    className="p-1.5 rounded hover:bg-strong text-fg-muted hover:text-fg-soft flex items-center justify-center max-sm:min-h-11 max-sm:min-w-11 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                    title={t('common.download')}
                    aria-label={t('list.downloadOf', { subject })}
                  >
                    <Download className="h-4 w-4" aria-hidden />
                  </a>
                  <button
                    type="button"
                    onClick={() => onDelete(email.id)}
                    className="p-1.5 rounded hover:bg-red-100 text-fg-muted hover:text-danger-fg flex items-center justify-center"
                    title={t('common.delete')}
                    aria-label={t('list.deleteOf', { subject })}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        {hasMore && (
          <div className="p-3 text-center">
            <Button variant="outline" size="sm" onClick={onLoadMore} isLoading={isLoadingMore}>
              {t('common.loadMore')}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailList;

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatBytes } from '../utils/format';
import { Mail, MailOpen, Trash2, Download, Check } from 'lucide-react';
import { Email } from '../types';
import { cn } from '../utils/cn';
import LoadError from './LoadError';
import Button from './Button';
import { parseSender } from '../utils/sender';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

interface EmailListProps {
  emails: Email[];
  selectedIds: Set<string>;
  onSelect: (id: string, isSelected: boolean) => void;
  onSelectAll: (selectAll: boolean) => void;
  onEmailClick: (email: Email) => void;
  onDelete: (id: string) => void;
  /** Arrived while the list was shown: they fade in. */
  freshIds?: Set<string>;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  onLoadMore?: () => void;
  activeEmailId?: string;
  isLoading?: boolean;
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
  freshIds,
  hasMore = false,
  isLoadingMore = false,
  onLoadMore,
  activeEmailId,
  isLoading = false,
  error,
  onRetry,
}) => {
  const allSelected = emails.length > 0 && selectedIds.size === emails.length;
  const someSelected = selectedIds.size > 0 && selectedIds.size < emails.length;
  const scrollRef = useStableScroll(emails);
  useEveryMinute();

  if (isLoading) {
    return (
      <div className="flex flex-col h-full">
        <div className="p-4 border-b bg-slate-50/50">
          <h3 className="font-semibold text-sm uppercase tracking-wider text-slate-500">
            Messages
          </h3>
        </div>
        <div className="flex-1 flex items-center justify-center p-8 text-slate-400">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
        </div>
      </div>
    );
  }

  if (error && emails.length === 0) {
    return (
      <div className="flex flex-col h-full">
        <div className="p-4 border-b bg-slate-50/50">
          <h3 className="font-semibold text-sm uppercase tracking-wider text-slate-500">
            Messages
          </h3>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <LoadError message={error} onRetry={onRetry} />
        </div>
      </div>
    );
  }

  if (emails.length === 0 && !hasMore) {
    return (
      <div className="flex flex-col h-full">
        <div className="p-4 border-b bg-slate-50/50">
          <h3 className="font-semibold text-sm uppercase tracking-wider text-slate-500">
            Messages
          </h3>
        </div>
        <div className="flex-1 flex items-center justify-center p-8 text-slate-400">
          <div className="text-center">
            <Mail className="h-12 w-12 mx-auto mb-3 opacity-30" />
            <p>Waiting for emails...</p>
            <p className="text-xs mt-1">New emails will appear here</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header with select all */}
      <div className="p-3 border-b bg-slate-50/50 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => onSelectAll(!allSelected)}
            aria-label={hasMore ? 'Select all loaded messages' : 'Select all messages'}
            title={hasMore ? 'Select all loaded messages' : 'Select all messages'}
            className={cn(
              'w-5 h-5 rounded border-2 flex items-center justify-center transition-colors',
              allSelected || someSelected
                ? 'bg-blue-600 border-blue-600 text-white'
                : 'border-slate-300 hover:border-slate-400'
            )}
          >
            {(allSelected || someSelected) && <Check className="h-3 w-3" />}
          </button>
          <span className="text-sm text-slate-600">
            {selectedIds.size === 0
              ? `${emails.length}${hasMore ? '+' : ''} messages`
              : allSelected && hasMore
                ? `All ${selectedIds.size} loaded selected`
                : `${selectedIds.size} selected`}
          </span>
        </div>
      </div>

      {/* The list is from before the failed refresh */}
      {error && (
        <div role="alert" className="flex items-center justify-between px-3 py-2 text-xs bg-red-50 text-red-700">
          <span>{error}</span>
          <button onClick={onRetry} className="font-medium underline ml-2">Try again</button>
        </div>
      )}

      {/* Email list */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto divide-y divide-slate-100 [overflow-anchor:none]">
        {emails.map((email) => {
          const isSelected = selectedIds.has(email.id);
          const isActive = activeEmailId === email.id;
          const isUnread = !email.isRead;
          const sender = parseSender(email.sender);

          return (
            <div
              key={email.id}
              className={cn(
                'group flex items-start p-3 cursor-pointer transition-colors',
                isActive ? 'bg-blue-50' : 'hover:bg-slate-50',
                isUnread && 'bg-blue-50/30',
                freshIds?.has(email.id) && 'animate-in fade-in duration-700'
              )}
              onClick={() => onEmailClick(email)}
            >
              {/* Checkbox */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(email.id, !isSelected);
                }}
                aria-label="Select message"
                aria-pressed={isSelected}
                className={cn(
                  'w-5 h-5 rounded border-2 flex items-center justify-center mt-0.5 mr-3 transition-colors shrink-0',
                  isSelected
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'border-slate-300 group-hover:border-slate-400'
                )}
              >
                {isSelected && <Check className="h-3 w-3" />}
              </button>

              {/* Mail icon */}
              <div className="shrink-0 mr-3 mt-0.5">
                {isUnread ? (
                  <Mail className="h-4 w-4 text-blue-600" />
                ) : (
                  <MailOpen className="h-4 w-4 text-slate-400" />
                )}
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between mb-0.5">
                  <span
                    className={cn(
                      'text-sm truncate',
                      isUnread ? 'font-semibold text-slate-900' : 'text-slate-700'
                    )}
                  >
                    {sender.name || sender.address}
                  </span>
                  <span className="text-xs text-slate-400 ml-2 shrink-0">
                    {dayjs(email.receivedAt).fromNow()}
                  </span>
                </div>
                <p
                  className={cn(
                    'text-sm truncate',
                    isUnread ? 'text-slate-800' : 'text-slate-600'
                  )}
                >
                  {email.subject || '(no subject)'}
                </p>
                {(email.sizeBytes ?? 0) > 0 && (
                  <span className="text-xs text-slate-400">
                    {formatBytes(email.sizeBytes!)}
                  </span>
                )}
              </div>

              {/* Hover actions */}
              <div className="shrink-0 ml-2 hidden group-hover:flex items-center space-x-1">
                <a
                  href={`/api/emails/${email.id}/download`}
                  download
                  onClick={(e) => e.stopPropagation()}
                  className="p-1.5 rounded hover:bg-slate-200 text-slate-500 hover:text-slate-700"
                  title="Download"
                >
                  <Download className="h-4 w-4" />
                </a>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(email.id);
                  }}
                  className="p-1.5 rounded hover:bg-red-100 text-slate-500 hover:text-red-600"
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
        {hasMore && (
          <div className="p-3 text-center">
            <Button variant="outline" size="sm" onClick={onLoadMore} isLoading={isLoadingMore}>
              Load more
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default EmailList;

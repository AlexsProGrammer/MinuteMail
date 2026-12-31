import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Paperclip } from 'lucide-react';
import dayjs from 'dayjs';
import api from '../api/axios';
import { SearchHit, SearchPage } from '../types';
import { errorMessage } from '../utils/errors';
import { parseSender } from '../utils/sender';
import { cn } from '../utils/cn';
import Button from './Button';
import { Card, CardContent, CardHeader, CardTitle } from './Card';
import LoadError from './LoadError';
import SearchForm from './SearchForm';
import Spinner from './Spinner';

/** The emails of all addresses that match "q". */
const Results: React.FC<{ q: string }> = ({ q }) => {
  const [items, setItems] = useState<SearchHit[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const lastLoad = useRef(0);

  /** The first page, or the one that follows "cursor". */
  const load = useCallback(
    async (cursor?: string) => {
      const current = ++lastLoad.current;
      setIsLoading(true);
      setError(null);
      try {
        const { data } = await api.get<SearchPage>('/emails/search', { params: { q, cursor } });
        if (current !== lastLoad.current) return;
        setItems((known) => (cursor ? [...known, ...data.items] : data.items));
        setNextCursor(data.nextCursor);
      } catch (failure) {
        if (current === lastLoad.current) setError(errorMessage(failure, 'Could not search the emails.'));
      } finally {
        if (current === lastLoad.current) setIsLoading(false);
      }
    },
    [q],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <p role="status" className="sr-only">
        {isLoading ? '' : `${items.length}${nextCursor ? '+' : ''} emails found`}
      </p>
      {!isLoading && !error && items.length === 0 && (
        <p className="px-6 pb-6 text-sm text-slate-600">No emails match your search.</p>
      )}
      {items.length > 0 && (
        <ul aria-label="Search results" className="divide-y divide-slate-100 border-t border-slate-200">
          {items.map((email) => {
            const sender = parseSender(email.sender);
            return (
              <li key={email.id}>
                <Link to={`/inbox/${email.aliasId}/${email.id}`} className="block px-4 sm:px-6 py-3 hover:bg-slate-50">
                  <span className="flex items-baseline justify-between gap-2">
                    <span
                      className={cn(
                        'truncate text-sm',
                        email.isRead ? 'text-slate-700' : 'font-semibold text-slate-900',
                      )}
                    >
                      {sender.name || sender.address}
                      {!email.isRead && <span className="sr-only"> (unread)</span>}
                    </span>
                    <span className="shrink-0 text-xs text-slate-600">{dayjs(email.receivedAt).fromNow()}</span>
                  </span>
                  <span className="block truncate text-sm text-slate-800">{email.subject || '(no subject)'}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-600">
                    <span className="truncate">{email.aliasAddress}</span>
                    {!!email.attachmentCount && <Paperclip className="h-3 w-3 shrink-0" role="img" aria-label="Attachments" />}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {isLoading && <Spinner label="Searching" className="p-4" />}
      {error && <LoadError message={error} onRetry={() => load(items.length ? (nextCursor ?? undefined) : undefined)} />}
      {nextCursor && !isLoading && !error && (
        <div className="p-3 text-center">
          <Button variant="outline" size="sm" onClick={() => load(nextCursor)}>
            Load more
          </Button>
        </div>
      )}
    </>
  );
};

const EmailSearch: React.FC<{ q: string; onSearch: (q: string) => void }> = ({ q, onSearch }) => (
  <Card>
    <CardHeader className="pb-4">
      <CardTitle>Search emails</CardTitle>
      <SearchForm label="Search all emails" value={q} onSearch={onSearch} />
    </CardHeader>
    {q && (
      <CardContent className="p-0">
        <Results key={q} q={q} />
      </CardContent>
    )}
  </Card>
);

export default EmailSearch;

import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Button from '../components/Button';
import Modal from '../components/Modal';
import CreateAliasDialog from '../components/CreateAliasDialog';
import LoadError from '../components/LoadError';
import EmailSearch from '../components/EmailSearch';
import Input from '../components/Input';
import toast from 'react-hot-toast';
import { errorMessage } from '../utils/errors';
import { 
  Plus, 
  Clock, 
  RefreshCw
} from 'lucide-react';
import api from '../api/axios';
import { Alias, ExtendDuration } from '../types';
import { useAliasActions } from '../hooks/useAliasActions';
import { useMediaQuery } from '../hooks/useMediaQuery';
import AliasCard from '../components/AliasCard';
import EmptyState from '../components/EmptyState';
import Spinner from '../components/Spinner';
import { useConfig } from '../context/ConfigContext';
import { useSocket } from '../context/SocketContext';
import { useLiveFallback } from '../hooks/useLiveFallback';
import AliasRow from '../components/AliasRow';
import { isExpired, now } from '../utils/time';
import { useTitle } from '../hooks/useTitle';
import i18n from '../i18n';
import { useTranslation } from 'react-i18next';

const createdAt = (alias: Alias) => (alias.createdAt ? new Date(alias.createdAt).getTime() : 0);
const newestFirst = (a: Alias, b: Alias) => createdAt(b) - createdAt(a);
const SORTS = {
  newest: { label: 'dashboard.sortNewest', compare: newestFirst },
  expiring: {
    label: 'dashboard.sortExpiring',
    compare: (a: Alias, b: Alias) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
  },
  unread: {
    label: 'common.unread',
    compare: (a: Alias, b: Alias) => (b.unreadCount ?? 0) - (a.unreadCount ?? 0) || newestFirst(a, b),
  },
};
type Sort = keyof typeof SORTS;
const SORT_KEY = 'alias_sort';
const storedSort = (): Sort => {
  const stored = localStorage.getItem(SORT_KEY);
  return stored && stored in SORTS ? (stored as Sort) : 'newest';
};

const Dashboard: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('common.dashboard'));
  const isPhone = useMediaQuery('(max-width: 639px)');
  const { aliasGraceHours, maxAliases } = useConfig();
  // Renders again when a timer runs out.
  const [, setExpired] = useState(0);
  const navigate = useNavigate();
  const [aliases, setAliases] = useState<Alias[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  
  // In the address of the page, so that "back" returns to the same view.
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = searchParams.get('filter') ?? '';
  const query = (searchParams.get('q') ?? '').trim().slice(0, 200);
  const changeParam = (name: 'filter' | 'q', value: string, replace = false) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (value) next.set(name, value);
        else next.delete(name);
        return next;
      },
      { replace },
    );

  const [sort, setSort] = useState(storedSort);
  const changeSort = (next: Sort) => {
    localStorage.setItem(SORT_KEY, next);
    setSort(next);
  };

  /** Answers may leave out fields, so they never replace what is known. */
  const merge = useCallback((changed: Alias) => {
    setAliases((current) =>
      current.some((alias) => alias.id === changed.id)
        ? current.map((alias) => (alias.id === changed.id ? { ...alias, ...changed } : alias))
        : [changed, ...current],
    );
  }, []);

  const fetchAliases = useCallback(async (showRefresh = false) => {
    if (showRefresh) setIsRefreshing(true);
    try {
      const response = await api.get<Alias[]>('/aliases');
      setAliases(response.data);
      setLoadError(null);
    } catch (error) {
      console.error('Failed to fetch aliases', error);
      const message = errorMessage(error, i18n.t('dashboard.loadFailed'));
      // A list that is already shown stays; otherwise the error takes its place.
      setLoadError(message);
      if (showRefresh) toast.error(message);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAliases();
  }, [fetchAliases]);

  // New emails, and what other tabs do.
  const { socket } = useSocket();
  useEffect(() => {
    if (!socket) return;
    const onChanged = (changed: Alias) => merge(changed);
    const onRemoved = ({ id }: { id: string }) =>
      setAliases((current) => current.filter((alias) => alias.id !== id));
    // Events may have been missed before.
    const onConnect = () => void fetchAliases();
    socket.on('alias_changed', onChanged);
    socket.on('alias_removed', onRemoved);
    socket.on('connect', onConnect);
    return () => {
      socket.off('alias_changed', onChanged);
      socket.off('alias_removed', onRemoved);
      socket.off('connect', onConnect);
    };
  }, [socket, fetchAliases, merge]);
  useLiveFallback(() => fetchAliases());

  const actions = useAliasActions(setAliases);

  const handleDeleteAlias = async () => {
    if (!isDeletingId) return;
    setActionLoading(true);
    if (await actions.remove(isDeletingId)) setIsDeletingId(null);
    setActionLoading(false);
  };

  const handleReload = () => {
    if (aliases.length === 0) setIsLoading(true);
    fetchAliases(true);
  };

  // Gone for good once the grace period is over, also before the server says so.
  const readable = aliases
    .filter((alias) => new Date(alias.expiresAt).getTime() + aliasGraceHours * 3_600_000 > now())
    .sort(SORTS[sort].compare);
  const needle = filter.trim().toLowerCase();
  const matching = readable.filter((alias) =>
    [alias.address, alias.note ?? ''].some((text) => text.toLowerCase().includes(needle)),
  );
  const active = matching.filter((alias) => !isExpired(alias.expiresAt));
  const expired = matching.filter((alias) => isExpired(alias.expiresAt));
  const deleting = aliases.find((alias) => alias.id === isDeletingId);
  const emailCount = deleting?.emailCount;

  const item = (alias: Alias) => ({
    alias,
    graceHours: aliasGraceHours,
    onOpen: () => navigate(`/inbox/${alias.id}`),
    onTogglePause: () => actions.setPaused(alias.id, !alias.isPaused),
    onExtend: (duration: ExtendDuration) => actions.extend(alias.id, duration),
    onDelete: () => setIsDeletingId(alias.id),
    onExpire: () => setExpired((count) => count + 1),
    onSaveNote: (note: string) => actions.saveNote(alias.id, note),
  });

  const list = (rows: Alias[]) =>
    isPhone ? (
      <ul className="divide-y divide-line border-t border-line">
        {rows.map((alias) => (
          <AliasCard key={alias.id} {...item(alias)} />
        ))}
      </ul>
    ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-fg-muted uppercase bg-page border-b border-line">
            <tr>
              <th className="px-3 lg:px-6 py-3 font-medium">{t('dashboard.address')}</th>
              <th className="px-3 lg:px-6 py-3 font-medium">{t('dashboard.expires')}</th>
              <th className="px-3 lg:px-6 py-3 font-medium">{t('dashboard.status')}</th>
              <th className="px-3 lg:px-6 py-3 font-medium text-right">{t('dashboard.actions')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {rows.map((alias) => (
              <AliasRow key={alias.id} {...item(alias)} />
            ))}
          </tbody>
        </table>
      </div>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-fg">{t('common.dashboard')}</h1>
          <p className="text-fg-muted">{t('dashboard.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={handleReload} disabled={isRefreshing}>
            <RefreshCw aria-hidden className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            {t('dashboard.reload')}
          </Button>
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" aria-hidden /> {t('dashboard.newAlias')}
          </Button>
        </div>
      </div>

      <EmailSearch q={query} onSearch={(q) => changeParam('q', q)} />

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>{t('dashboard.yourAliases')}</CardTitle>
            <label className="text-sm text-fg-muted flex items-center gap-2">
              {t('dashboard.sortBy')}
              <select
                value={sort}
                onChange={(e) => changeSort(e.target.value as Sort)}
                className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg-soft"
              >
                {Object.entries(SORTS).map(([value, option]) => (
                  <option key={value} value={value}>
                    {t(option.label)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {readable.length > 0 && (
            <Input
              type="search"
              aria-label={t('dashboard.filter')}
              placeholder={t('dashboard.filter')}
              value={filter}
              // Every key would be an entry of the history.
              onChange={(e) => changeParam('filter', e.target.value, true)}
            />
          )}
          {!isLoading && !loadError && (
            <p className="text-sm text-fg-muted">
              {t('dashboard.count', { used: readable.length, max: maxAliases })}
            </p>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <Spinner label={t('dashboard.loading')} className="p-8" />
          ) : loadError && aliases.length === 0 ? (
            <LoadError message={loadError} onRetry={handleReload} />
          ) : needle && active.length === 0 ? (
            <p className="px-6 pb-6 text-sm text-fg-muted">
              {expired.length > 0 ? t('dashboard.noActiveMatch') : t('dashboard.noMatch')}
            </p>
          ) : active.length === 0 ? (
            <EmptyState icon={Clock} title={t('dashboard.empty')} className="sm:p-12">
              <p className="mt-1 mb-6 max-w-md">
                {t('dashboard.emptyText')}
              </p>
              <Button size="lg" onClick={() => setIsCreateModalOpen(true)}>
                <Plus className="mr-2 h-5 w-5" aria-hidden /> {t('dashboard.createFirst')}
              </Button>
            </EmptyState>
          ) : (
            list(active)
          )}
        </CardContent>
      </Card>

      {expired.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>{t('common.expired')}</CardTitle>
            <p className="text-sm text-fg-muted">
              {t('dashboard.expiredText', { hours: aliasGraceHours })}
            </p>
          </CardHeader>
          <CardContent className="p-0">{list(expired)}</CardContent>
        </Card>
      )}

      {isCreateModalOpen && (
        <CreateAliasDialog
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={merge}
          onDone={(created) => navigate(`/inbox/${created.id}`)}
        />
      )}

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!isDeletingId}
        onClose={() => setIsDeletingId(null)}
        keepOpen={actionLoading}
        title={t('dashboard.deleteTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsDeletingId(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" onClick={handleDeleteAlias} isLoading={actionLoading}>
              {t('dashboard.deleteForever')}
            </Button>
          </>
        }
      >
        <p className="text-fg-muted">
          {emailCount === undefined
            ? t('dashboard.deleteAll')
            : t('dashboard.deleteCount', { count: emailCount })}{' '}
          {t('dashboard.noReuse')}
        </p>
      </Modal>
    </div>
  );
};

export default Dashboard;

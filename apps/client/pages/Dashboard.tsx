import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Button from '../components/Button';
import Modal from '../components/Modal';
import CreateAliasDialog from '../components/CreateAliasDialog';
import LoadError from '../components/LoadError';
import toast from 'react-hot-toast';
import { errorMessage } from '../utils/errors';
import { 
  Plus, 
  Clock, 
  RefreshCw
} from 'lucide-react';
import api from '../api/axios';
import { Alias, ExtendDuration } from '../types';
import { useConfig } from '../context/ConfigContext';
import { useSocket } from '../context/SocketContext';
import { useLiveFallback } from '../hooks/useLiveFallback';
import AliasRow from '../components/AliasRow';
import { isExpired, now } from '../utils/time';
import { useTitle } from '../hooks/useTitle';

const createdAt = (alias: Alias) => (alias.createdAt ? new Date(alias.createdAt).getTime() : 0);
const newestFirst = (a: Alias, b: Alias) => createdAt(b) - createdAt(a);
const SORTS = {
  newest: { label: 'Newest', compare: newestFirst },
  expiring: {
    label: 'Expiring soon',
    compare: (a: Alias, b: Alias) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
  },
  unread: {
    label: 'Unread',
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
  useTitle('Dashboard');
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
      const message = errorMessage(error, 'Could not load your aliases.');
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

  const handleDeleteAlias = async () => {
    if (!isDeletingId) return;
    setActionLoading(true);
    try {
      await api.delete(`/aliases/${isDeletingId}`);
      setAliases((prev) => prev.filter((a) => a.id !== isDeletingId));
      setIsDeletingId(null);
    } catch (error) {
      console.error('Failed to delete alias', error);
      toast.error(errorMessage(error, 'Failed to delete alias.'));
    } finally {
      setActionLoading(false);
    }
  };

  const handleExtendAlias = async (id: string, duration: ExtendDuration) => {
    try {
      const response = await api.patch<Alias>(`/aliases/${id}/extend`, { duration });
      setAliases((prev) => prev.map((a) => (a.id === id ? { ...a, ...response.data } : a)));
    } catch (error) {
      console.error('Failed to extend alias', error);
      toast.error(errorMessage(error, 'Failed to extend duration.'));
    }
  };

  const handleTogglePause = async (id: string, paused: boolean) => {
    try {
      const response = await api.patch<Alias>(`/aliases/${id}/pause`, { paused });
      setAliases((prev) => prev.map((a) => (a.id === id ? { ...a, ...response.data } : a)));
    } catch (error) {
      console.error('Failed to toggle pause', error);
      toast.error(errorMessage(error, 'Failed to toggle pause.'));
    }
  };

  const handleSaveNote = async (id: string, note: string) => {
    try {
      const response = await api.patch<Alias>(`/aliases/${id}`, { note });
      setAliases((prev) => prev.map((a) => (a.id === id ? { ...a, ...response.data } : a)));
    } catch (error) {
      toast.error(errorMessage(error, 'Could not save the note.'));
    }
  };

  const handleReload = () => {
    if (aliases.length === 0) setIsLoading(true);
    fetchAliases(true);
  };

  // Gone for good once the grace period is over, also before the server says so.
  const readable = aliases
    .filter((alias) => new Date(alias.expiresAt).getTime() + aliasGraceHours * 3_600_000 > now())
    .sort(SORTS[sort].compare);
  const active = readable.filter((alias) => !isExpired(alias.expiresAt));
  const expired = readable.filter((alias) => isExpired(alias.expiresAt));
  const deleting = aliases.find((alias) => alias.id === isDeletingId);
  const emailCount = deleting?.emailCount;

  const table = (rows: Alias[]) => (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left">
        <thead className="text-xs text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
          <tr>
            <th className="px-6 py-3 font-medium">Address</th>
            <th className="px-6 py-3 font-medium">Expires</th>
            <th className="px-6 py-3 font-medium">Status</th>
            <th className="px-6 py-3 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((alias) => (
            <AliasRow
              key={alias.id}
              alias={alias}
              graceHours={aliasGraceHours}
              onOpen={() => navigate(`/inbox/${alias.id}`)}
              onTogglePause={() => handleTogglePause(alias.id, !alias.isPaused)}
              onExtend={(duration) => handleExtendAlias(alias.id, duration)}
              onDelete={() => setIsDeletingId(alias.id)}
              onExpire={() => setExpired((count) => count + 1)}
              onSaveNote={(note) => handleSaveNote(alias.id, note)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-slate-500">Manage your active email aliases.</p>
        </div>
        <div className="flex items-center space-x-2">
          <Button variant="outline" onClick={handleReload} disabled={isRefreshing}>
            <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Reload
          </Button>
          <Button onClick={() => setIsCreateModalOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> New Alias
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle>Your Aliases</CardTitle>
            <label className="text-sm text-slate-500 flex items-center gap-2">
              Sort by
              <select
                value={sort}
                onChange={(e) => changeSort(e.target.value as Sort)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-700"
              >
                {Object.entries(SORTS).map(([value, option]) => (
                  <option key={value} value={value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {!isLoading && !loadError && (
            <p className="text-sm text-slate-500">
              {readable.length} of {maxAliases} addresses
            </p>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div role="status" aria-label="Loading aliases" className="p-8 text-center text-slate-500">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto" />
            </div>
          ) : loadError && aliases.length === 0 ? (
            <LoadError message={loadError} onRetry={handleReload} />
          ) : active.length === 0 ? (
            <div className="p-12 text-center flex flex-col items-center text-slate-500">
              <div className="bg-slate-100 p-4 rounded-full mb-4">
                <Clock className="h-8 w-8 opacity-50" />
              </div>
              <p className="mb-1 font-medium text-slate-700">You don't have any active aliases yet.</p>
              <p className="mb-6 max-w-md">
                Create an address, paste it where you would give your own, and read what arrives here.
              </p>
              <Button size="lg" onClick={() => setIsCreateModalOpen(true)}>
                <Plus className="mr-2 h-5 w-5" /> Create your first address
              </Button>
            </div>
          ) : (
            table(active)
          )}
        </CardContent>
      </Card>

      {expired.length > 0 && (
        <Card>
          <CardHeader className="pb-4">
            <CardTitle>Expired</CardTitle>
            <p className="text-sm text-slate-500">
              These receive no email. You can still read and restore them until they are deleted,{' '}
              {aliasGraceHours} hours after they expired.
            </p>
          </CardHeader>
          <CardContent className="p-0">{table(expired)}</CardContent>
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
        title="Delete Alias"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsDeletingId(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDeleteAlias} isLoading={actionLoading}>
              Delete Forever
            </Button>
          </>
        }
      >
        <p className="text-slate-600">
          {emailCount === undefined
            ? 'All its emails will be deleted.'
            : `${emailCount} ${emailCount === 1 ? 'email' : 'emails'} will be deleted.`}{' '}
          The address cannot be used again.
        </p>
      </Modal>
    </div>
  );
};

export default Dashboard;

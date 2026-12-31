import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Button from '../components/Button';
import Modal from '../components/Modal';
import Input from '../components/Input';
import LoadError from '../components/LoadError';
import toast from 'react-hot-toast';
import { errorMessage } from '../utils/errors';
import { 
  Plus, 
  Clock, 
  RefreshCw, 
  AlertCircle
} from 'lucide-react';
import api from '../api/axios';
import { Alias } from '../types';
import { useConfig } from '../context/ConfigContext';
import { useSocket } from '../context/SocketContext';
import { useLiveFallback } from '../hooks/useLiveFallback';
import AliasRow from '../components/AliasRow';
import { isExpired, now } from '../utils/time';

const createdAt = (alias: Alias) => (alias.createdAt ? new Date(alias.createdAt).getTime() : 0);
const newestFirst = (a: Alias, b: Alias) => createdAt(b) - createdAt(a);

const Dashboard: React.FC = () => {
  const { mailDomain, aliasGraceHours, maxAliases } = useConfig();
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
  
  // Custom alias naming state
  const [customSlug, setCustomSlug] = useState('');
  const [slugError, setSlugError] = useState<string | null>(null);
  const [isCheckingSlug, setIsCheckingSlug] = useState(false);
  const [useCustomName, setUseCustomName] = useState(false);

  const fetchAliases = useCallback(async (showRefresh = false) => {
    if (showRefresh) setIsRefreshing(true);
    try {
      const response = await api.get<Alias[]>('/aliases');
      setAliases([...response.data].sort(newestFirst));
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
    const onChanged = (changed: Alias) =>
      setAliases((current) =>
        [...current.filter((alias) => alias.id !== changed.id), changed].sort(newestFirst),
      );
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
  }, [socket, fetchAliases]);
  useLiveFallback(() => fetchAliases());

  // Check slug availability with debounce
  useEffect(() => {
    if (!useCustomName || !customSlug.trim()) {
      setSlugError(null);
      return;
    }

    // Validate format
    if (!/^[a-zA-Z0-9._-]+$/.test(customSlug)) {
      setSlugError('Only letters, numbers, dots, dashes, and underscores');
      return;
    }

    if (customSlug.length < 3) {
      setSlugError('At least 3 characters');
      return;
    }

    if (customSlug.startsWith('.') || customSlug.endsWith('.') || customSlug.includes('..')) {
      setSlugError('No dot at the start or end, and no two in a row');
      return;
    }

    if (customSlug.length > 20) {
      setSlugError('Maximum 20 characters');
      return;
    }

    const checkSlug = async () => {
      setIsCheckingSlug(true);
      try {
        const response = await api.get<{ available: boolean; reason?: string }>(
          `/aliases/check/${customSlug}`
        );
        if (!response.data.available) {
          setSlugError(response.data.reason || 'Alias not available');
        } else {
          setSlugError(null);
        }
      } catch (error) {
        console.error('Failed to check slug', error);
        setSlugError(errorMessage(error, 'Could not check availability'));
      } finally {
        setIsCheckingSlug(false);
      }
    };

    const timer = setTimeout(checkSlug, 500);
    return () => clearTimeout(timer);
  }, [customSlug, useCustomName]);

  const handleCreateAlias = async () => {
    if (useCustomName && (slugError || isCheckingSlug)) return;
    
    setActionLoading(true);
    try {
      await api.post('/aliases', {
        slug: useCustomName && customSlug.trim() ? customSlug.trim() : undefined,
      });
      await fetchAliases();
      setIsCreateModalOpen(false);
      setCustomSlug('');
      setUseCustomName(false);
    } catch (error) {
      console.error('Failed to create alias', error);
      toast.error(errorMessage(error, 'Failed to create alias'));
    } finally {
      setActionLoading(false);
    }
  };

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

  const handleExtendAlias = async (id: string) => {
    try {
      await api.patch(`/aliases/${id}/extend`, { duration: '1hour' });
      await fetchAliases();
    } catch (error) {
      console.error('Failed to extend alias', error);
      toast.error(errorMessage(error, 'Failed to extend duration.'));
    }
  };

  const handleTogglePause = async (id: string, paused: boolean) => {
    try {
      const response = await api.patch<Alias>(`/aliases/${id}/pause`, { paused });
      setAliases((prev) =>
        prev.map((a) => (a.id === id ? { ...a, ...response.data } : a))
      );
    } catch (error) {
      console.error('Failed to toggle pause', error);
      toast.error(errorMessage(error, 'Failed to toggle pause.'));
    }
  };

  const handleReload = () => {
    if (aliases.length === 0) setIsLoading(true);
    fetchAliases(true);
  };

  // Gone for good once the grace period is over, also before the server says so.
  const readable = aliases.filter(
    (alias) => new Date(alias.expiresAt).getTime() + aliasGraceHours * 3_600_000 > now(),
  );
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
              onExtend={() => handleExtendAlias(alias.id)}
              onDelete={() => setIsDeletingId(alias.id)}
              onExpire={() => setExpired((count) => count + 1)}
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
          <CardTitle>Your Aliases</CardTitle>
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
              <p className="mb-4">You don't have any active aliases yet.</p>
              <Button variant="outline" onClick={() => setIsCreateModalOpen(true)}>
                Create one now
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

      {/* Create Alias Modal */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setCustomSlug('');
          setUseCustomName(false);
          setSlugError(null);
        }}
        title="Create New Alias"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setIsCreateModalOpen(false);
                setCustomSlug('');
                setUseCustomName(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCreateAlias}
              isLoading={actionLoading}
              disabled={useCustomName && (!!slugError || isCheckingSlug || !customSlug.trim())}
            >
              {useCustomName ? 'Create Custom Alias' : 'Generate Random Alias'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-slate-600">
            Create a new email address. This alias will be active for 1 hour by default and can be extended.
            Its emails are kept until {aliasGraceHours} hours after it expired.
          </p>

          <div className="flex items-center space-x-2">
            <input
              type="checkbox"
              id="useCustomName"
              checked={useCustomName}
              onChange={(e) => {
                setUseCustomName(e.target.checked);
                if (!e.target.checked) {
                  setCustomSlug('');
                  setSlugError(null);
                }
              }}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <label htmlFor="useCustomName" className="text-sm text-slate-700">
              Use custom alias name
            </label>
          </div>

          {useCustomName && (
            <div className="space-y-2">
              <div className="flex items-center">
                <Input
                  placeholder="myalias"
                  value={customSlug}
                  onChange={(e) => setCustomSlug(e.target.value.toLowerCase())}
                  className={`rounded-r-none ${slugError ? 'border-red-500' : ''}`}
                  maxLength={20}
                />
                <span className="px-3 py-2 bg-slate-100 border border-l-0 border-slate-300 rounded-r-md text-sm text-slate-500">
                  @{mailDomain}
                </span>
              </div>
              {isCheckingSlug && (
                <p className="text-sm text-slate-500 flex items-center">
                  <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                  Checking availability...
                </p>
              )}
              {slugError && (
                <p className="text-sm text-red-600 flex items-center">
                  <AlertCircle className="h-3 w-3 mr-1" />
                  {slugError}
                </p>
              )}
              {!slugError && !isCheckingSlug && customSlug.trim() && (
                <p className="text-sm text-green-600">✓ Alias available</p>
              )}
            </div>
          )}

          <div className="bg-slate-50 p-3 rounded border border-slate-200 text-xs text-slate-500">
            Tip: Custom names are reserved permanently and cannot be reused once deleted.
          </div>
        </div>
      </Modal>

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

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import Button from '../../components/Button';
import { Card, CardContent } from '../../components/Card';
import Input from '../../components/Input';
import LoadError from '../../components/LoadError';
import Modal from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import { useConfig } from '../../context/ConfigContext';
import { AdminUser, AdminUserPage } from '../../types';
import { errorMessage } from '../../utils/errors';
import { formatBytes } from '../../utils/format';
import Spinner from '../../components/Spinner';

const PAGE_SIZE = 25;

const Users: React.FC = () => {
  const { user: me } = useAuth();
  const { mailEnabled } = useConfig();
  const [data, setData] = useState<AdminUserPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await api.get<AdminUserPage>('/admin/users', {
        params: { search: search || undefined, page, pageSize: PAGE_SIZE },
      });
      setData(response.data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the users.'));
    }
  }, [search, page]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (user: AdminUser, action: () => Promise<unknown>, done: string) => {
    setBusy(user.id);
    try {
      await action();
      toast.success(done);
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'That did not work.'));
    } finally {
      setBusy(null);
    }
  };

  const update = (user: AdminUser, change: Partial<AdminUser>, done: string) =>
    run(user, () => api.patch(`/admin/users/${user.id}`, change), done);

  const actions = (user: AdminUser) => {
    const self = user.id === me?.id;
    const props = { size: 'sm' as const, variant: 'outline' as const, disabled: busy === user.id };
    return (
      <div className="flex flex-wrap justify-end gap-1">
        {!self && (
          <>
            <Button
              {...props}
              onClick={() =>
                update(user, { isActive: !user.isActive }, user.isActive ? 'Account locked.' : 'Account unlocked.')
              }
            >
              {user.isActive ? 'Lock' : 'Unlock'}
            </Button>
            <Button
              {...props}
              onClick={() =>
                update(user, { isMasterAdmin: !user.isMasterAdmin }, user.isMasterAdmin ? 'Admin removed.' : 'Admin added.')
              }
            >
              {user.isMasterAdmin ? 'Remove admin' : 'Make admin'}
            </Button>
            <Button {...props} onClick={() => setDeleting(user)}>
              Delete
            </Button>
          </>
        )}
        <Button
          {...props}
          onClick={() => run(user, () => api.post(`/admin/users/${user.id}/end-sessions`), 'Sessions ended.')}
        >
          End sessions
        </Button>
        {mailEnabled && user.isActive && (
          <Button
            {...props}
            onClick={() => run(user, () => api.post(`/admin/users/${user.id}/reset-link`), 'Reset link sent.')}
          >
            Send reset link
          </Button>
        )}
      </div>
    );
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <Input
          id="user-search"
          type="search"
          label="Search by email"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        {!mailEnabled && (
          <p className="text-sm text-slate-600">
            This server sends no email. To reset a password, run{' '}
            <code className="break-all">pnpm --filter api admin:reset-link &lt;email&gt;</code> on the server.
          </p>
        )}
        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : !data ? (
          <Spinner label="Loading users" />
        ) : (
          <>
            <div className="border rounded-lg overflow-x-auto">
              <table className="stacked w-full text-sm">
                <thead className="bg-slate-50 border-b text-left text-slate-600">
                  <tr>
                    <th className="px-4 py-2 font-medium">Account</th>
                    <th className="px-4 py-2 font-medium">Aliases</th>
                    <th className="px-4 py-2 font-medium">Emails</th>
                    <th className="px-4 py-2 font-medium">Storage</th>
                    <th className="px-4 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((user) => (
                    <tr key={user.id}>
                      <td className="px-4 py-2">
                        <div className="font-medium break-all">{user.email}</div>
                        <div className="text-xs text-slate-500">
                          {[
                            user.isMasterAdmin && 'Admin',
                            !user.isActive && 'Locked',
                            user.emailVerified ? 'Verified' : 'Not verified',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td data-label="Aliases" className="px-4 py-2">{user.aliasCount}</td>
                      <td data-label="Emails" className="px-4 py-2">{user.emailCount}</td>
                      <td data-label="Storage" className="px-4 py-2 whitespace-nowrap">{formatBytes(user.storageBytes)}</td>
                      <td className="px-4 py-2">{actions(user)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
              <span>{data.total} accounts</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Button>
                <span>Page {page} of {pages}</span>
                <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
      <Modal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete account"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const user = deleting!;
                setDeleting(null);
                run(user, () => api.delete(`/admin/users/${user.id}`), 'Account deleted.');
              }}
            >
              Delete account
            </Button>
          </>
        }
      >
        <p className="text-slate-600 break-all">
          Delete {deleting?.email} with all its addresses and emails? This cannot be undone. The addresses
          cannot be used again.
        </p>
      </Modal>
    </Card>
  );
};

export default Users;

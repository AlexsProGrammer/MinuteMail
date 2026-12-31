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
import { Trans, useTranslation } from 'react-i18next';

const PAGE_SIZE = 25;

const Users: React.FC = () => {
  const { t } = useTranslation();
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
      setError(errorMessage(err, t('users.loadFailed')));
    }
  }, [search, page, t]);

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
      toast.error(errorMessage(err, t('users.failed')));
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
                update(user, { isActive: !user.isActive }, user.isActive ? t('users.locked') : t('users.unlocked'))
              }
            >
              {user.isActive ? t('users.lock') : t('users.unlock')}
            </Button>
            <Button
              {...props}
              onClick={() =>
                update(user, { isMasterAdmin: !user.isMasterAdmin }, user.isMasterAdmin ? t('users.adminRemoved') : t('users.adminAdded'))
              }
            >
              {user.isMasterAdmin ? t('users.removeAdmin') : t('users.makeAdmin')}
            </Button>
            <Button {...props} onClick={() => setDeleting(user)}>
              {t('common.delete')}
            </Button>
          </>
        )}
        <Button
          {...props}
          onClick={() => run(user, () => api.post(`/admin/users/${user.id}/end-sessions`), t('users.sessionsEnded'))}
        >
          {t('users.endSessions')}
        </Button>
        {mailEnabled && user.isActive && (
          <Button
            {...props}
            onClick={() => run(user, () => api.post(`/admin/users/${user.id}/reset-link`), t('users.resetSent'))}
          >
            {t('users.sendReset')}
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
          label={t('users.search')}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        {!mailEnabled && (
          <p className="text-sm text-fg-muted">
            <Trans i18nKey="users.noMail" components={{ 1: <code className="break-all" /> }} />
          </p>
        )}
        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : !data ? (
          <Spinner label={t('users.loading')} />
        ) : (
          <>
            <div className="border rounded-lg overflow-x-auto">
              <table className="stacked w-full text-sm">
                <thead className="bg-page border-b text-left text-fg-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">{t('users.account')}</th>
                    <th className="px-4 py-2 font-medium">{t('users.aliases')}</th>
                    <th className="px-4 py-2 font-medium">{t('users.emails')}</th>
                    <th className="px-4 py-2 font-medium">{t('users.storage')}</th>
                    <th className="px-4 py-2 font-medium text-right">{t('invites.actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.items.map((user) => (
                    <tr key={user.id}>
                      <td className="px-4 py-2">
                        <div className="font-medium break-all">{user.email}</div>
                        <div className="text-xs text-fg-muted">
                          {[
                            user.isMasterAdmin && t('users.admin'),
                            !user.isActive && t('users.lockedBadge'),
                            user.emailVerified ? t('users.verified') : t('users.notVerified'),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </td>
                      <td data-label={t('users.aliases')} className="px-4 py-2">{user.aliasCount}</td>
                      <td data-label={t('users.emails')} className="px-4 py-2">{user.emailCount}</td>
                      <td data-label={t('users.storage')} className="px-4 py-2 whitespace-nowrap">{formatBytes(user.storageBytes)}</td>
                      <td className="px-4 py-2">{actions(user)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-fg-muted">
              <span>{t('users.count', { count: data.total })}</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {t('users.previous')}
                </Button>
                <span>{t('users.page', { page, pages })}</span>
                <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  {t('users.next')}
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
      <Modal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        title={t('users.deleteTitle')}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const user = deleting!;
                setDeleting(null);
                run(user, () => api.delete(`/admin/users/${user.id}`), t('users.deleted'));
              }}
            >
              {t('users.deleteTitle')}
            </Button>
          </>
        }
      >
        <p className="text-fg-muted break-all">
          {t('users.deleteText', { email: deleting?.email })}
        </p>
      </Modal>
    </Card>
  );
};

export default Users;

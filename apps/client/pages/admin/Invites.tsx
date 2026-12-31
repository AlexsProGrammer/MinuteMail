import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import Button from '../../components/Button';
import { Card, CardContent } from '../../components/Card';
import CopyButton from '../../components/CopyButton';
import Input from '../../components/Input';
import LoadError from '../../components/LoadError';
import { useConfig } from '../../context/ConfigContext';
import { Invite } from '../../types';
import { errorMessage } from '../../utils/errors';
import { inviteUrl } from '../../utils/invite';
import Spinner from '../../components/Spinner';
import dayjs from 'dayjs';
import i18n from '../../i18n';
import { useTranslation } from 'react-i18next';

const status = (invite: Invite) => {
  if (invite.usedAt) return <span className="text-fg-muted">{i18n.t('invites.used')}</span>;
  if (new Date(invite.expiresAt) < new Date()) return <span className="text-danger-fg">{i18n.t('invites.expired')}</span>;
  return <span className="text-ok-fg">{i18n.t('invites.active')}</span>;
};

const Invites: React.FC = () => {
  const { t } = useTranslation();
  const { mailEnabled } = useConfig();
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const load = async () => {
    try {
      setInvites((await api.get<Invite[]>('/invites')).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, t('invites.loadFailed')));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreating(true);
    try {
      const { data } = await api.post<Invite>('/invites', { email: email || undefined, expiresInDays: 7 });
      setLink(inviteUrl(data.token));
      setEmail('');
      if (data.emailSent === false) {
        toast.error(
          mailEnabled
            ? t('invites.mailFailed')
            : t('invites.noMail'),
        );
      } else if (data.emailSent) {
        toast.success(t('invites.sent'));
      }
      load();
    } catch (err) {
      toast.error(errorMessage(err, t('invites.createFailed')));
    } finally {
      setIsCreating(false);
    }
  };

  const revoke = async (id: string) => {
    try {
      await api.delete(`/invites/${id}`);
      load();
    } catch (err) {
      toast.error(errorMessage(err, t('invites.revokeFailed')));
    }
  };

  return (
    <Card>
      <CardContent className="pt-6 space-y-4">
        <p className="text-fg-muted text-sm">
          {t('invites.intro')}
        </p>
        <form onSubmit={create} className="flex flex-col sm:flex-row sm:items-end gap-2">
          <Input
            id="invite-email"
            type="email"
            label={t('invites.restrict')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Button type="submit" isLoading={isCreating} className="shrink-0">
            <Plus className="h-4 w-4 mr-1" aria-hidden />
            {t('invites.create')}
          </Button>
        </form>

        {link && (
          <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-sm text-ok-fg font-medium mb-2">{t('invites.created')}</p>
            <div className="flex items-center space-x-2">
              <code className="flex-1 min-w-0 break-all text-xs bg-surface px-2 py-1 rounded border">
                {link}
              </code>
              <CopyButton text={link} title={t('common.copyLink')} />
            </div>
          </div>
        )}

        {error ? (
          <LoadError message={error} onRetry={load} />
        ) : !invites ? (
          <Spinner label={t('invites.loading')} />
        ) : invites.length === 0 ? (
          <p className="text-sm text-fg-muted">{t('invites.none')}</p>
        ) : (
          <div className="border rounded-lg overflow-x-auto">
            <table className="stacked w-full text-sm">
              <thead className="bg-page border-b text-left text-fg-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('common.email')}</th>
                  <th className="px-4 py-2 font-medium">{t('invites.status')}</th>
                  <th className="px-4 py-2 font-medium">{t('invites.expires')}</th>
                  <th className="px-4 py-2 font-medium text-right">{t('invites.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {invites.map((invite) => (
                  <tr key={invite.id}>
                    <td className="px-4 py-2 break-all">{invite.email || t('invites.any')}</td>
                    <td data-label={t('invites.status')} className="px-4 py-2">{status(invite)}</td>
                    <td data-label={t('invites.expires')} className="px-4 py-2 text-fg-muted">
                      {dayjs(invite.expiresAt).format('LL')}
                    </td>
                    <td className="px-4 py-2 text-right space-x-1">
                      {!invite.usedAt && new Date(invite.expiresAt) > new Date() && (
                        <>
                          <CopyButton text={inviteUrl(invite.token)} title={t('common.copyLink')} />
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revoke(invite.id)}
                            title={t('invites.revoke')}
                            aria-label={t('invites.revokeFor', { email: invite.email || t('invites.anyone') })}
                            className="text-danger-fg"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default Invites;

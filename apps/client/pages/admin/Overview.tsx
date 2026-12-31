import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import { Card, CardContent } from '../../components/Card';
import LoadError from '../../components/LoadError';
import { AdminOverview } from '../../types';
import { errorMessage } from '../../utils/errors';
import { formatBytes } from '../../utils/format';
import Spinner from '../../components/Spinner';
import { useTranslation } from 'react-i18next';

const Overview: React.FC = () => {
  const { t } = useTranslation();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setData((await api.get<AdminOverview>('/admin/overview')).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, t('overview.failed')));
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <LoadError message={error} onRetry={load} />;
  if (!data) return <Spinner label={t('overview.loading')} />;

  const rows: [string, React.ReactNode][] = [
    [t('overview.accounts'), data.users],
    [t('overview.locked'), data.lockedUsers],
    [t('overview.admins'), data.admins],
    [t('overview.aliases'), data.aliases],
    [t('overview.emails'), data.emails],
    [t('overview.storage'), formatBytes(data.storageBytes)],
    [t('overview.invites'), data.openInvites],
    [t('overview.database'), data.services.database === 'ok' ? t('overview.ok') : t('overview.problem')],
    [t('overview.redis'), data.services.redis === 'ok' ? t('overview.ok') : t('overview.problem')],
    [t('overview.mail'), data.services.outgoingMail ? t('overview.configured') : t('overview.notConfigured')],
  ];

  return (
    <Card>
      <CardContent className="pt-6">
        <dl className="divide-y">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-fg-muted">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};

export default Overview;

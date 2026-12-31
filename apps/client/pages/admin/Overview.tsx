import React, { useEffect, useState } from 'react';
import api from '../../api/axios';
import { Card, CardContent } from '../../components/Card';
import LoadError from '../../components/LoadError';
import { AdminOverview } from '../../types';
import { errorMessage } from '../../utils/errors';
import { formatBytes } from '../../utils/format';
import Spinner from '../../components/Spinner';

const Overview: React.FC = () => {
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setData((await api.get<AdminOverview>('/admin/overview')).data);
      setError(null);
    } catch (err) {
      setError(errorMessage(err, 'Could not load the overview.'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <LoadError message={error} onRetry={load} />;
  if (!data) return <Spinner label="Loading overview" />;

  const rows: [string, React.ReactNode][] = [
    ['Accounts', data.users],
    ['Locked accounts', data.lockedUsers],
    ['Active admins', data.admins],
    ['Active aliases', data.aliases],
    ['Stored emails', data.emails],
    ['Storage used', formatBytes(data.storageBytes)],
    ['Open invites', data.openInvites],
    ['Database', data.services.database === 'ok' ? 'OK' : 'Problem'],
    ['Redis', data.services.redis === 'ok' ? 'OK' : 'Problem'],
    ['Outgoing mail', data.services.outgoingMail ? 'Configured' : 'Not configured'],
  ];

  return (
    <Card>
      <CardContent className="pt-6">
        <dl className="divide-y">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4 py-2">
              <dt className="text-slate-600">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
};

export default Overview;

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import NotFound from './NotFound';
import Invites from './admin/Invites';
import Overview from './admin/Overview';
import Users from './admin/Users';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const TABS = [
  { id: 'users', Content: Users },
  { id: 'invites', Content: Invites },
  { id: 'overview', Content: Overview },
];

const Admin: React.FC = () => {
  const { t } = useTranslation();
  const { user } = useAuth();
  useTitle(t('common.admin'));
  const [params, setParams] = useSearchParams();
  // The API refuses others anyway.
  if (!user?.isMasterAdmin) return <NotFound />;

  const active = TABS.find((tab) => tab.id === params.get('tab')) ?? TABS[0];

  return (
    <div className="space-y-6 w-full max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold tracking-tight text-fg">{t('common.admin')}</h1>
      <nav className="flex flex-wrap gap-2" aria-label={t('admin.sections')}>
        {TABS.map((tab) => (
          <Button
            key={tab.id}
            variant={tab === active ? 'primary' : 'ghost'}
            aria-current={tab === active ? 'page' : undefined}
            onClick={() => setParams({ tab: tab.id })}
          >
            {t(`admin.${tab.id}`)}
          </Button>
        ))}
      </nav>
      <active.Content />
    </div>
  );
};

export default Admin;

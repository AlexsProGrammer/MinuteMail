import React from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import NotFound from './NotFound';
import Invites from './admin/Invites';
import Overview from './admin/Overview';
import Users from './admin/Users';
import { useTitle } from '../hooks/useTitle';

const TABS = [
  { id: 'users', label: 'Users', Content: Users },
  { id: 'invites', label: 'Invites', Content: Invites },
  { id: 'overview', label: 'Overview', Content: Overview },
];

const Admin: React.FC = () => {
  const { user } = useAuth();
  useTitle('Admin');
  const [params, setParams] = useSearchParams();
  // The API refuses others anyway.
  if (!user?.isMasterAdmin) return <NotFound />;

  const active = TABS.find((tab) => tab.id === params.get('tab')) ?? TABS[0];

  return (
    <div className="space-y-6 w-full max-w-5xl mx-auto">
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Admin</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Admin sections">
        {TABS.map((tab) => (
          <Button
            key={tab.id}
            variant={tab === active ? 'primary' : 'ghost'}
            aria-current={tab === active ? 'page' : undefined}
            onClick={() => setParams({ tab: tab.id })}
          >
            {tab.label}
          </Button>
        ))}
      </nav>
      <active.Content />
    </div>
  );
};

export default Admin;

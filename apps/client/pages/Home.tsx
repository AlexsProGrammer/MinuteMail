import React from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import { ArrowRight, ShieldCheck, Zap, Clock } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const Home: React.FC = () => {
  const { t } = useTranslation();
  const { registrationOpen, aliasGraceHours } = useConfig();
  const navigate = useNavigate();
  const { user } = useAuth();
  useTitle();

  const start = () => navigate(user ? '/dashboard' : registrationOpen ? '/register' : '/login');

  return (
    <div className="flex flex-col items-center justify-center space-y-12 py-12">
      <section className="text-center space-y-6 max-w-3xl">
        <h1 className="text-4xl md:text-6xl font-extrabold text-fg tracking-tight">
          {t('home.title1')} <br />
          <span className="text-link">{t('home.title2')}</span>
        </h1>
        <p className="text-lg text-fg-muted max-w-2xl mx-auto">
          {t('home.lead')}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" onClick={start} className="w-full sm:w-auto">
            {t('home.start')} <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          {!user && registrationOpen && (
            <Button variant="outline" size="lg" onClick={() => navigate('/login')} className="w-full sm:w-auto">
              {t('common.logIn')}
            </Button>
          )}
        </div>
        {!user && !registrationOpen && (
          <p className="text-sm text-fg-muted">
            {t('home.closed')}
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-5xl">
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-surface shadow-xs border border-line-soft">
          <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center mb-4">
            <Zap className="h-6 w-6 text-link" />
          </div>
          <h3 className="text-xl font-bold mb-2">{t('home.realtime')}</h3>
          <p className="text-fg-muted">{t('home.realtimeText')}</p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-surface shadow-xs border border-line-soft">
          <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center mb-4">
            <ShieldCheck className="h-6 w-6 text-green-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">{t('home.spam')}</h3>
          <p className="text-fg-muted">{t('home.spamText')}</p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-surface shadow-xs border border-line-soft">
          <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center mb-4">
            <Clock className="h-6 w-6 text-purple-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">{t('home.duration')}</h3>
          <p className="text-fg-muted">{t('home.durationText', { hours: aliasGraceHours })}</p>
        </div>
      </section>
    </div>
  );
};

export default Home;

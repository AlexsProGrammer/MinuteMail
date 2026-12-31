import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, CardContent } from '../components/Card';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import api from '../api/axios';
import { CheckCircle, XCircle } from 'lucide-react';
import { errorMessage } from '../utils/errors';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const VerifyEmail: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('verify.title'));
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  /** Why it failed. */
  const [message, setMessage] = useState<{ error?: unknown; noToken?: boolean }>({});

  const token = searchParams.get('token');

  // A link works only once, so it must not be sent twice (React runs effects twice in development).
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage({ noToken: true });
      return;
    }
    if (sent.current === token) return;
    sent.current = token;
    verifyEmail();
  }, [token]);

  const verifyEmail = async () => {
    try {
      await api.post('/auth/verify-email', { token });
      setStatus('success');
      await refreshUser();
    } catch (error) {
      setStatus('error');
      setMessage({ error });
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardContent className="pt-6 text-center">
          {status === 'loading' && (
            <>
              <Spinner label={t('verify.spinner')} className="mb-4" />
              <h1 className="text-xl font-bold text-fg">{t('verify.working')}</h1>
              <p className="text-fg-muted mt-2">{t('verify.wait')}</p>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
              <h1 className="text-xl font-bold text-fg">{t('verify.success')}</h1>
              <p className="text-fg-muted mt-2">{t('verify.confirmed')}</p>
              <Button className="mt-4" onClick={() => navigate('/dashboard')}>
                {t('verify.toDashboard')}
              </Button>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="h-12 w-12 text-red-600 mx-auto mb-4" />
              <h1 className="text-xl font-bold text-fg">{t('verify.failedTitle')}</h1>
              <p className="text-fg-muted mt-2">{message.noToken ? t('verify.noToken') : errorMessage(message.error, t('verify.failed'))}</p>
              <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>
                {t('common.returnHome')}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default VerifyEmail;

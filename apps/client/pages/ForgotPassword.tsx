import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import Button from '../components/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import { useConfig } from '../context/ConfigContext';
import { errorMessage } from '../utils/errors';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const ForgotPassword: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('forgot.title'));
  const { mailEnabled } = useConfig();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSent, setIsSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      await api.post('/auth/forgot-password', { email });
      setIsSent(true);
    } catch (err) {
      setError(errorMessage(err, t('forgot.failed')));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">{t('forgot.heading')}</CardTitle>
        </CardHeader>
        <CardContent>
          {!mailEnabled ? (
            <p className="text-sm text-fg-muted">
              {t('forgot.noMail')}
            </p>
          ) : isSent ? (
            <p role="status" className="text-sm text-fg-muted">{t('forgot.sent')}</p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Input
                id="email"
                type="email"
                label={t('common.emailAddress')}
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {error && <div role="alert" className="text-sm text-danger-fg font-medium">{error}</div>}
              <Button type="submit" className="w-full" isLoading={isLoading}>{t('forgot.submit')}</Button>
            </form>
          )}
          <div className="mt-4 text-center text-sm">
            <Link to="/login" className="text-link font-medium hover:underline">{t('forgot.backToLogin')}</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ForgotPassword;

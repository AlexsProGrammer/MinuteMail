import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import Button from '../components/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/errors';
import { MIN_PASSWORD_LENGTH, passwordRule } from '../utils/password';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const ResetPassword: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('reset.title'));
  const [searchParams] = useSearchParams();
  const { refreshUser } = useAuth();
  const token = searchParams.get('token');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('common.passwordTooShort', { min: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (password !== confirmation) {
      setError(t('common.passwordsDiffer'));
      return;
    }
    setIsLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
      // Every session has ended, also one of this browser.
      await refreshUser();
    } catch (err) {
      setError(errorMessage(err, t('reset.failed')));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">{t('reset.heading')}</CardTitle>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="text-center space-y-3">
              <p role="status" className="text-sm text-fg-muted">
                {t('reset.done')}
              </p>
              <Link to="/login" className="text-link font-medium underline">{t('common.logIn')}</Link>
            </div>
          ) : !token ? (
            <p className="text-sm text-fg-muted">{t('reset.incomplete')}</p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Input
                id="password"
                type="password"
                label={t('common.newPassword')}
                hint={passwordRule()}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Input
                id="confirm-password"
                type="password"
                label={t('common.confirmNewPassword')}
                autoComplete="new-password"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                required
              />
              {error && <div role="alert" className="text-sm text-danger-fg font-medium">{error}</div>}
              <Button type="submit" className="w-full" isLoading={isLoading}>{t('reset.submit')}</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;

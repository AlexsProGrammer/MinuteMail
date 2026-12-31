import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import TwoFactorForm from '../components/TwoFactorForm';
import { useConfig } from '../context/ConfigContext';
import { errorMessage } from '../utils/errors';
import { afterLogin, LoginState } from '../utils/redirect';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const Login: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('login.title'));
  const { registrationOpen, mailEnabled } = useConfig();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsCode, setNeedsCode] = useState(!!(location.state as LoginState | null)?.twoFactor);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    if (!email || !password) {
      setError(t('common.fillAll'));
      setIsLoading(false);
      return;
    }

    try {
      if (await login(email, password)) setNeedsCode(true);
    } catch (err) {
      setError(errorMessage(err, t('login.invalid')));
    } finally {
      setIsLoading(false);
    }
  };

  // Also right after a successful login.
  if (user) {
    const target = afterLogin(location.state);
    return <Navigate to={target} state={target.state} replace />;
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">{needsCode ? t('login.codeHeading') : t('login.heading')}</CardTitle>
        </CardHeader>
        <CardContent>
          {needsCode ? (
            <TwoFactorForm
              onRestart={(message) => {
                setError(message);
                setNeedsCode(false);
              }}
            />
          ) : (
          <>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input id="email" name="email" type="email" label={t('common.emailAddress')} placeholder={t('common.emailPlaceholder')} autoComplete="username" />
            <Input id="password" name="password" type="password" label={t('common.password')} placeholder="••••••••" autoComplete="current-password" />
            {error && <div role="alert" className="text-sm text-danger-fg font-medium">{error}</div>}
            <Button type="submit" className="w-full" isLoading={isLoading}>{t('login.submit')}</Button>
          </form>
          {mailEnabled && (
            <div className="mt-4 text-center text-sm">
              <Link to="/forgot-password" className="text-link hover:underline">{t('login.forgot')}</Link>
            </div>
          )}
          {registrationOpen && (
            <div className="mt-4 text-center text-sm">
              <span className="text-fg-muted">{t('login.noAccount')} </span>
              <button onClick={() => navigate('/register', { state: location.state })} className="text-link font-medium underline">
                {t('common.signUp')}
              </button>
            </div>
          )}
          </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;

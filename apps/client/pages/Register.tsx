import React, { useState, useEffect } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { useConfig } from '../context/ConfigContext';
import { codeMessage, errorMessage } from '../utils/errors';
import { afterLogin } from '../utils/redirect';
import { MIN_PASSWORD_LENGTH, passwordRule } from '../utils/password';
import { useTitle } from '../hooks/useTitle';
import { useTranslation } from 'react-i18next';

const Register: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('register.title'));
  const { registrationOpen: isRegistrationAllowed } = useConfig();
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Get invite token from URL
  const inviteToken = searchParams.get('invite');
  const [inviteValid, setInviteValid] = useState<boolean | null>(null);
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);

  // Validate invite token on component mount
  useEffect(() => {
    if (inviteToken) {
      validateInvite();
    }
  }, [inviteToken]);

  const validateInvite = async () => {
    try {
      const response = await api.get<{ valid: boolean; email?: string; reason?: string }>(
        `/invites/validate/${inviteToken}`
      );
      setInviteValid(response.data.valid);
      if (response.data.email) {
        setInviteEmail(response.data.email);
      }
      if (!response.data.valid) {
        setError(codeMessage(response.data.reason) ?? t('register.invalidLink'));
      }
    } catch {
      setInviteValid(false);
      setError(t('register.checkFailed'));
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirm-password') as string;

    if (!email || !password) {
      setError(t('common.fillAll'));
      setIsLoading(false);
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(t('common.passwordTooShort', { min: MIN_PASSWORD_LENGTH }));
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError(t('common.passwordsDiffer'));
      setIsLoading(false);
      return;
    }

    try {
      // Only if the address was taken by an account with two-factor login, and the password is its one.
      if (await register(email, password, inviteToken || undefined)) {
        navigate('/login', { state: { ...location.state, twoFactor: true } });
      }
    } catch (err) {
      // 401: the registration was accepted, but the login failed. The address was taken.
      setError(
        (err as { response?: { status?: number } }).response?.status === 401
          ? t('register.takenMaybe')
          : errorMessage(err, t('register.failed')),
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Also right after a successful registration.
  if (user) {
    const target = afterLogin(location.state);
    return <Navigate to={target} state={target.state} replace />;
  }

  // Show closed message only if registration is disabled AND no valid invite
  if (!isRegistrationAllowed && !inviteToken) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md">
           <CardContent className="pt-6 text-center">
             <h1 className="text-xl font-bold text-fg">{t('register.closed')}</h1>
             <p className="text-fg-muted mt-2">{t('register.closedText')}</p>
             <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>{t('common.returnHome')}</Button>
           </CardContent>
        </Card>
      </div>
    );
  }

  // Show invalid invite message
  if (inviteToken && inviteValid === false) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md">
           <CardContent className="pt-6 text-center">
             <h1 className="text-xl font-bold text-fg">{t('register.invalidTitle')}</h1>
             <p className="text-fg-muted mt-2">{error || t('errors.invite_invalid')}</p>
             <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>{t('common.returnHome')}</Button>
           </CardContent>
        </Card>
      </div>
    );
  }

  // Show loading while validating invite
  if (inviteToken && inviteValid === null) {
    return (
      <Spinner label={t('register.checking')} className="items-center min-h-[60vh]" />
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">{t('register.heading')}</CardTitle>
          {inviteToken && inviteValid && (
            <p className="text-center text-sm text-ok-fg mt-2">
              {t('register.withInvite')}
            </p>
          )}
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input 
              id="email" 
              name="email" 
              type="email" 
              label={t('common.emailAddress')} 
              autoComplete="username"
              placeholder={t('common.emailPlaceholder')}
              defaultValue={inviteEmail || ''}
              readOnly={!!inviteEmail}
              className={inviteEmail ? 'bg-muted text-fg-muted cursor-not-allowed' : undefined}
            />
            <Input id="password" name="password" type="password" label={t('common.password')} placeholder="••••••••" autoComplete="new-password" hint={passwordRule()} />
            <Input id="confirm-password" name="confirm-password" type="password" label={t('common.confirmPassword')} placeholder="••••••••" autoComplete="new-password" />
            {error && <div role="alert" className="text-sm text-danger-fg font-medium">{error}</div>}
            <Button type="submit" className="w-full" isLoading={isLoading}>{t('common.signUp')}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Register;

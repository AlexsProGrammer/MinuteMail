import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import Input from '../components/Input';
import api from '../api/axios';
import { Card, CardHeader, CardTitle, CardContent } from '../components/Card';
import Button from '../components/Button';
import AccountData from '../components/AccountData';
import TwoFactorSettings from '../components/TwoFactorSettings';
import LegalLinks from '../components/LegalLinks';
import LoadError from '../components/LoadError';
import NotificationSettings from '../components/NotificationSettings';
import Spinner from '../components/Spinner';
import { errorMessage, retryAfter } from '../utils/errors';
import { UserProfile } from '../types';
import { MIN_PASSWORD_LENGTH, passwordRule } from '../utils/password';
import { Settings as SettingsIcon, Key, Mail, Shield, Send, LogOut } from 'lucide-react';
import { useTitle } from '../hooks/useTitle';
import AppearanceSettings from '../components/AppearanceSettings';
import dayjs from 'dayjs';
import { Trans, useTranslation } from 'react-i18next';

const Settings: React.FC = () => {
  const { t } = useTranslation();
  useTitle(t('common.settings'));
  const { user, logoutAll } = useAuth();
  const { mailEnabled } = useConfig();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  
  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Email change state
  const [newEmail, setNewEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [isChangingEmail, setIsChangingEmail] = useState(false);
  const [emailPassword, setEmailPassword] = useState('');
  const [emailCooldown, setEmailCooldown] = useState(0);

  // Email verification state
  const [isSendingVerification, setIsSendingVerification] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [verificationCooldown, setVerificationCooldown] = useState(0);

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    fetchProfile();
  }, [user]);

  // Counts down the waiting time that the server returned.
  useEffect(() => {
    if (verificationCooldown <= 0) return;
    const timeout = setTimeout(() => setVerificationCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [verificationCooldown]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const timeout = setTimeout(() => setEmailCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timeout);
  }, [emailCooldown]);

  const fetchProfile = async () => {
    try {
      const response = await api.get<UserProfile>('/settings/profile');
      setProfile(response.data);
      setProfileError(null);
    } catch (error) {
      console.error('Failed to fetch profile', error);
      setProfileError(errorMessage(error, t('settings.profileFailed')));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendVerification = async () => {
    if (verificationCooldown > 0) return;
    
    setIsSendingVerification(true);
    setVerificationMessage(null);
    try {
      const response = await api.post<{ retryAfter: number }>('/settings/send-verification');
      setVerificationCooldown(response.data.retryAfter);
      setVerificationMessage({ text: t('settings.verificationSent'), ok: true });
    } catch (error) {
      setVerificationCooldown(retryAfter(error));
      setVerificationMessage({ text: errorMessage(error, t('settings.verificationFailed')), ok: false });
    } finally {
      setIsSendingVerification(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword !== confirmPassword) {
      setPasswordError(t('common.passwordsDiffer'));
      return;
    }

    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(t('common.passwordTooShort', { min: MIN_PASSWORD_LENGTH }));
      return;
    }

    setIsChangingPassword(true);
    try {
      await api.patch('/settings/password', { currentPassword, newPassword });
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      setPasswordError(errorMessage(error, t('settings.passwordFailed')));
    } finally {
      setIsChangingPassword(false);
    }
  };

  const sendEmailChange = async (address: string) => {
    setEmailError(null);
    setEmailSuccess(false);
    setIsChangingEmail(true);
    try {
      const response = await api.post<{ retryAfter: number }>('/settings/email', {
        newEmail: address,
        password: emailPassword,
      });
      setEmailCooldown(response.data.retryAfter);
      setEmailSuccess(true);
      setNewEmail('');
      setEmailPassword('');
      await fetchProfile();
    } catch (error) {
      setEmailCooldown(retryAfter(error));
      setEmailError(errorMessage(error, t('settings.emailFailed')));
    } finally {
      setIsChangingEmail(false);
    }
  };

  const handleEmailChange = (e: React.FormEvent) => {
    e.preventDefault();
    // Without a new address, the pending one is sent again.
    const address = newEmail || profile?.pendingEmail;
    if (!address) {
      setEmailError(t('settings.enterEmail'));
      return;
    }
    sendEmailChange(address);
  };

  const handleCancelEmailChange = async () => {
    setEmailError(null);
    setEmailSuccess(false);
    try {
      await api.delete('/settings/email');
      await fetchProfile();
    } catch (error) {
      setEmailError(errorMessage(error, t('settings.cancelFailed')));
    }
  };

  const handleLogoutAll = async () => {
    setIsLoggingOut(true);
    try {
      await logoutAll();
    } catch {
      setIsLoggingOut(false); // Reported by logoutAll.
    }
  };

  if (isLoading) {
    return <Spinner label={t('settings.loading')} className="items-center min-h-[400px]" />;
  }

  if (profileError && !profile) {
    return (
      <LoadError
        message={profileError}
        onRetry={() => {
          setIsLoading(true);
          fetchProfile();
        }}
      />
    );
  }

  return (
    <div className="space-y-6 w-full min-w-0 max-w-2xl mx-auto">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-fg">{t('common.settings')}</h1>
        <p className="text-fg-muted">{t('settings.subtitle')}</p>
      </div>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <SettingsIcon className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('settings.profile')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 border-b">
              <span className="text-fg-muted">{t('common.email')}</span>
              <span className="font-medium min-w-0 break-all">{profile?.email}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 border-b">
              <span className="text-fg-muted">{t('settings.accountType')}</span>
              <span className="font-medium flex items-center">
                {profile?.isMasterAdmin && (
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-fg mr-2">
                    <Shield className="h-3 w-3 mr-1" />
                    {t('settings.masterAdmin')}
                  </span>
                )}
                {t('settings.user')}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 border-b">
              <span className="text-fg-muted">{t('settings.verifiedLabel')}</span>
              <div className="flex items-center gap-2">
                <span className={`font-medium ${profile?.emailVerified ? 'text-ok-fg' : 'text-warn-fg'}`}>
                  {profile?.emailVerified ? t('settings.verified') : t('settings.notVerified')}
                </span>
                {!profile?.emailVerified && mailEnabled && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSendVerification}
                    isLoading={isSendingVerification}
                    disabled={verificationCooldown > 0}
                    title={
                      verificationCooldown > 0
                        ? t('settings.waitSeconds', { seconds: verificationCooldown })
                        : t('settings.sendVerification')
                    }
                  >
                    {verificationCooldown > 0 ? (
                      `${verificationCooldown}s`
                    ) : (
                      <><Send className="h-3 w-3 mr-1" /> {t('settings.verify')}</>
                    )}
                  </Button>
                )}
              </div>
            </div>
            {verificationMessage && (
              <div className={`text-sm p-2 rounded ${verificationMessage.ok ? 'bg-green-50 text-ok-fg' : 'bg-red-50 text-danger-fg'}`}>
                {verificationMessage.text}
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
              <span className="text-fg-muted">{t('settings.memberSince')}</span>
              <span className="font-medium">
                {profile?.createdAt && dayjs(profile.createdAt).format('LL')}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Change Password Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Key className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('settings.changePassword')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordChange} className="space-y-4">
            {/* For password managers: whose password this is. */}
            <input type="email" autoComplete="username" value={profile?.email ?? ''} readOnly hidden />
            <Input
              id="current-password"
              type="password"
              label={t('settings.currentPassword')}
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <Input
              id="new-password"
              type="password"
              label={t('common.newPassword')}
              hint={passwordRule()}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              minLength={MIN_PASSWORD_LENGTH}
            />
            <Input
              id="confirm-new-password"
              type="password"
              label={t('common.confirmNewPassword')}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            {passwordError && (
              <p role="alert" className="text-danger-fg text-sm">{passwordError}</p>
            )}
            {passwordSuccess && (
              <p role="status" className="text-ok-fg text-sm">{t('settings.passwordChanged')}</p>
            )}
            <Button type="submit" isLoading={isChangingPassword}>
              {t('settings.changePassword')}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Change Email Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <Mail className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('settings.changeEmail')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!mailEnabled ? (
            <p className="text-fg-muted text-sm">
              {t('settings.noMail')}
            </p>
          ) : (
          <form onSubmit={handleEmailChange} className="space-y-4">
            {profile?.pendingEmail && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                <p className="text-sm text-warn-fg">
                  <Trans
                    i18nKey="settings.pending"
                    values={{ email: profile.pendingEmail }}
                    components={{ 1: <strong className="break-all" /> }}
                  />
                </p>
                <Button type="button" size="sm" variant="outline" onClick={handleCancelEmailChange}>
                  {t('common.cancel')}
                </Button>
              </div>
            )}
            <Input
              id="new-email"
              type="email"
              label={t('settings.newEmail')}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={t('settings.newEmailPlaceholder')}
              required={!profile?.pendingEmail}
            />
            <Input
              id="email-password"
              type="password"
              label={t('settings.passwordToConfirm')}
              autoComplete="current-password"
              value={emailPassword}
              onChange={(e) => setEmailPassword(e.target.value)}
              required
            />
            {emailError && (
              <p role="alert" className="text-danger-fg text-sm">{emailError}</p>
            )}
            {emailSuccess && (
              <p role="status" className="text-ok-fg text-sm">
                {t('settings.emailSent')}
              </p>
            )}
            <Button type="submit" isLoading={isChangingEmail} disabled={emailCooldown > 0}>
              {emailCooldown > 0
                ? t('settings.waitSeconds', { seconds: emailCooldown })
                : profile?.pendingEmail && !newEmail
                  ? t('settings.sendAgain')
                  : t('settings.changeEmail')}
            </Button>
          </form>
          )}
        </CardContent>
      </Card>

      {profile && <TwoFactorSettings profile={profile} onChange={fetchProfile} />}

      <AppearanceSettings />

      <NotificationSettings />

      {/* Sessions Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center">
            <LogOut className="mr-2 h-5 w-5 shrink-0" aria-hidden />
            {t('settings.sessions')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-fg-muted text-sm mb-4">
            {t('settings.sessionsText')}
          </p>
          <Button variant="outline" onClick={handleLogoutAll} isLoading={isLoggingOut}>
            {t('settings.logoutAll')}
          </Button>
        </CardContent>
      </Card>

      <AccountData />

      <p className="flex flex-wrap gap-x-4 text-sm text-fg-muted">
        <Link to="/about" className="underline inline-flex items-center max-sm:min-h-11">{t('common.about')}</Link>
        <LegalLinks />
      </p>
    </div>
  );
};

export default Settings;

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import QRCode from 'qrcode';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import api from '../api/axios';
import { UserProfile } from '../types';
import { errorMessage } from '../utils/errors';
import { saveFile } from '../utils/saveFile';
import Button from './Button';
import { Card, CardContent, CardHeader, CardTitle } from './Card';
import Input from './Input';

interface Setup {
  secret: string;
  qr: string;
}

/** Switches two-factor login on and off. */
const TwoFactorSettings: React.FC<{ profile: UserProfile; onChange: () => Promise<void> }> = ({
  profile,
  onChange,
}) => {
  const { t } = useTranslation();
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const run = async (event: React.FormEvent, action: () => Promise<void>) => {
    event.preventDefault();
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(errorMessage(failure, t('twoFactor.failed')));
    }
    setIsBusy(false);
  };

  const start = (event: React.FormEvent) =>
    run(event, async () => {
      const { data } = await api.post<{ secret: string; uri: string }>('/settings/2fa/setup', { password });
      // Drawn here: the secret is sent to no other service.
      setSetup({ secret: data.secret, qr: await QRCode.toDataURL(data.uri, { margin: 2, width: 220 }) });
      setPassword('');
    });

  const confirm = (event: React.FormEvent) =>
    run(event, async () => {
      const { data } = await api.post<{ recoveryCodes: string[] }>('/settings/2fa/enable', { code });
      setRecoveryCodes(data.recoveryCodes);
      setSetup(null);
      setCode('');
      await onChange();
    });

  const disable = (event: React.FormEvent) =>
    run(event, async () => {
      await api.post('/settings/2fa/disable', { password, code });
      setPassword('');
      setCode('');
      setRecoveryCodes(null);
      toast.success(t('twoFactor.disabled'));
      await onChange();
    });

  const passwordField = (
    <Input
      id="two-factor-password"
      type="password"
      label={t('settings.passwordToConfirm')}
      autoComplete="current-password"
      value={password}
      onChange={(event) => setPassword(event.target.value)}
      required
    />
  );
  const codeField = (label: string) => (
    <Input
      id="two-factor-code"
      label={label}
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      value={code}
      onChange={(event) => setCode(event.target.value)}
      required
    />
  );
  const message = error && <p role="alert" className="text-danger-fg text-sm">{error}</p>;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center">
          <ShieldCheck className="mr-2 h-5 w-5 shrink-0" aria-hidden />
          {t('twoFactor.title')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-fg-muted">{t('twoFactor.text')}</p>
        {profile.twoFactorRequired && !profile.twoFactorEnabled && (
          <p className="text-sm text-warn-fg">{t('errors.two_factor_required')}</p>
        )}

        {recoveryCodes && (
          <div role="status" className="space-y-3 rounded-lg border border-line p-3">
            <p className="text-sm font-medium">{t('twoFactor.recoveryText')}</p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-sm">
              {recoveryCodes.map((value) => (
                <li key={value}>{value}</li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  saveFile(new Blob([recoveryCodes.join('\n') + '\n'], { type: 'text/plain' }), 'minutemail-recovery-codes.txt')
                }
              >
                {t('common.download')}
              </Button>
              <Button size="sm" onClick={() => setRecoveryCodes(null)}>{t('twoFactor.saved')}</Button>
            </div>
          </div>
        )}

        {profile.twoFactorEnabled ? (
          <form onSubmit={disable} className="space-y-4">
            <p className="text-sm text-ok-fg font-medium">{t('twoFactor.on')}</p>
            <p className="text-sm text-fg-muted">
              {t('twoFactor.codesLeft', { count: profile.recoveryCodesLeft })}
            </p>
            {passwordField}
            {codeField(t('login.code'))}
            {message}
            <Button type="submit" variant="outline" isLoading={isBusy}>{t('twoFactor.disable')}</Button>
          </form>
        ) : !profile.twoFactorAvailable ? (
          <p className="text-sm text-fg-muted">{t('errors.two_factor_unavailable')}</p>
        ) : setup ? (
          <form onSubmit={confirm} className="space-y-4">
            <p className="text-sm text-fg-muted">{t('twoFactor.scan')}</p>
            <img src={setup.qr} alt={t('twoFactor.qr')} width={220} height={220} className="rounded bg-white" />
            <p className="text-sm text-fg-muted">
              {t('twoFactor.manual')} <code className="break-all font-mono text-fg">{setup.secret}</code>
            </p>
            {codeField(t('twoFactor.appCode'))}
            {message}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" isLoading={isBusy}>{t('twoFactor.confirm')}</Button>
              <Button type="button" variant="ghost" onClick={() => { setSetup(null); setCode(''); setError(null); }}>
                {t('common.cancel')}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={start} className="space-y-4">
            {passwordField}
            {message}
            <Button type="submit" isLoading={isBusy}>{t('twoFactor.enable')}</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
};

export default TwoFactorSettings;

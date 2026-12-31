import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/errors';
import Button from './Button';
import Input from './Input';

/** The second step of a login. */
const TwoFactorForm: React.FC<{ onRestart: (message: string | null) => void }> = ({ onRestart }) => {
  const { t } = useTranslation();
  const { verifyCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      await verifyCode(code);
    } catch (failure) {
      const message = errorMessage(failure, t('login.codeFailed'));
      // The preliminary session is over: back to the password.
      if ((failure as { response?: { status?: number } }).response?.status === 401) return onRestart(message);
      setError(message);
    }
    setIsLoading(false);
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Input
        id="code"
        label={t('login.code')}
        hint={t('login.codeHint')}
        autoComplete="one-time-code"
        autoCapitalize="none"
        spellCheck={false}
        autoFocus
        required
        value={code}
        onChange={(event) => setCode(event.target.value)}
      />
      {error && <div role="alert" className="text-sm text-danger-fg font-medium">{error}</div>}
      <Button type="submit" className="w-full" isLoading={isLoading}>{t('login.verify')}</Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => onRestart(null)}>
        {t('login.startOver')}
      </Button>
    </form>
  );
};

export default TwoFactorForm;

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';
import Button from '../components/Button';
import { setServerTime } from '../utils/time';
import { useTranslation } from 'react-i18next';

// Settings of this installation, read from the API so that one build works everywhere.
export interface AppConfig {
  mailDomain: string;
  registrationOpen: boolean;
  /** Whether the server can send email. */
  mailEnabled: boolean;
  serverTime?: string;
  /** How long an expired address can still be read and restored. */
  aliasGraceHours: number;
  /** How many addresses an account can have at once. */
  maxAliases: number;
  /** Which legal pages the operator provides. */
  legal: { privacy: boolean; imprint: boolean };
}

const ConfigContext = createContext<AppConfig>({
  mailDomain: '',
  registrationOpen: false,
  mailEnabled: false,
  aliasGraceHours: 24,
  maxAliases: 50,
  legal: { privacy: false, imprint: false },
});

export const ConfigProvider = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [failed, setFailed] = useState(false);

  const loadConfig = async () => {
    setFailed(false);
    try {
      const response = await api.get<AppConfig>('/config');
      if (response.data.serverTime) setServerTime(response.data.serverTime);
      setConfig(response.data);
    } catch (error) {
      console.error('Failed to load the configuration', error);
      setFailed(true);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen space-y-4 px-4 text-center">
        <p className="text-fg-muted">{t('common.serverUnreachable')}</p>
        <Button onClick={loadConfig}>{t('common.tryAgain')}</Button>
      </div>
    );
  }

  if (!config) return null;

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
};

export const useConfig = () => useContext(ConfigContext);

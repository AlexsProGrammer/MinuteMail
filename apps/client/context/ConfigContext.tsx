import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';
import Button from '../components/Button';

// Settings of this installation, read from the API so that one build works everywhere.
export interface AppConfig {
  mailDomain: string;
  registrationOpen: boolean;
  /** Whether the server can send email. */
  mailEnabled: boolean;
}

const ConfigContext = createContext<AppConfig>({ mailDomain: '', registrationOpen: false, mailEnabled: false });

export const ConfigProvider = ({ children }: { children: ReactNode }) => {
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [failed, setFailed] = useState(false);

  const loadConfig = async () => {
    setFailed(false);
    try {
      const response = await api.get<AppConfig>('/config');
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
        <p className="text-slate-600">The server cannot be reached.</p>
        <Button onClick={loadConfig}>Try again</Button>
      </div>
    );
  }

  if (!config) return null;

  return <ConfigContext.Provider value={config}>{children}</ConfigContext.Provider>;
};

export const useConfig = () => useContext(ConfigContext);

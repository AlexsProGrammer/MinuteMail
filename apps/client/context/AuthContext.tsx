import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import toast from 'react-hot-toast';
import api, { onUnauthorized } from '../api/axios';
import Button from '../components/Button';
import { User } from '../types';
import { errorMessage } from '../utils/errors';
import i18n, { chooseLanguage } from '../i18n';
import { useTranslation } from 'react-i18next';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  /** True if the account needs a code too: then call "verifyCode". */
  login: (email: string, password: string) => Promise<boolean>;
  verifyCode: (code: string) => Promise<void>;
  /** Like "login", as the new account is logged in right away. */
  register: (email: string, password: string, inviteToken?: string) => Promise<boolean>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const fetchUser = async () => (await api.get<{ user: User | null }>('/auth/me')).data.user;

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUnreachable, setIsUnreachable] = useState(false);

  const refreshUser = async () => {
    try {
      setUser(await fetchUser());
    } catch (error) {
      console.error('Failed to refresh user', error);
    }
  };

  const checkAuth = async () => {
    setIsLoading(true);
    setIsUnreachable(false);
    try {
      setUser(await fetchUser());
    } catch (error) {
      // The answer is 200 with or without a session, so this says nothing about it.
      console.error('Session check failed', error);
      setIsUnreachable(true);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    // Entries of earlier versions.
    localStorage.removeItem('token');
    localStorage.removeItem('guest_alias');
    checkAuth();
  }, []);

  // The choice of the account applies on every device; null follows the browser.
  const userId = user?.id;
  const language = user?.language;
  useEffect(() => {
    if (userId) chooseLanguage(language);
  }, [userId, language]);

  useEffect(() => {
    if (!user) return;
    onUnauthorized(() => {
      toast.error(i18n.t('auth.sessionExpired'), { id: 'session-expired' });
      setUser(null);
    });
    return () => onUnauthorized(null);
  }, [user]);

  const login = async (email: string, password: string) => {
    const { data } = await api.post<{ user?: User; twoFactorRequired?: boolean }>('/auth/login', { email, password });
    if (data.twoFactorRequired) return true;
    setUser(data.user!);
    return false;
  };

  const verifyCode = async (code: string) => {
    const { data } = await api.post<{ user: User }>('/auth/login/2fa', { code });
    setUser(data.user);
  };

  const register = async (email: string, password: string, inviteToken?: string) => {
    const url = inviteToken ? `/auth/register?invite=${inviteToken}` : '/auth/register';
    await api.post(url, { email, password });
    // Auto-login after registration
    return login(email, password);
  };

  const endSession = async (path: '/auth/logout' | '/auth/logout-all') => {
    try {
      await api.post(path);
    } catch (error: any) {
      // 401: the session had ended already. Otherwise the cookie is still valid.
      if (error.response?.status !== 401) {
        toast.error(errorMessage(error, i18n.t('auth.logoutFailed')));
        throw error;
      }
    }
    setUser(null);
  };
  const logout = () => endSession('/auth/logout');
  const logoutAll = () => endSession('/auth/logout-all');

  const deleteAccount = async (password: string) => {
    await api.delete('/account', { data: { password } });
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, verifyCode, register, logout, logoutAll, deleteAccount, refreshUser }}>
      {isUnreachable ? (
        <div className="flex flex-col items-center justify-center min-h-screen space-y-4 px-4 text-center">
          <p className="text-fg-muted">{t('common.serverUnreachable')}</p>
          <Button onClick={checkAuth}>{t('common.tryAgain')}</Button>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

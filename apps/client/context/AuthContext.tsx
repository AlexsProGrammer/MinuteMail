import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import api from '../api/axios';
import Button from '../components/Button';
import { User, AuthResponse } from '../types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, inviteToken?: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUnreachable, setIsUnreachable] = useState(false);

  const refreshUser = async () => {
    try {
      const response = await api.get<User>('/settings/profile');
      setUser(response.data);
    } catch (error) {
      console.error('Failed to refresh user', error);
    }
  };

  const checkAuth = async () => {
    setIsLoading(true);
    setIsUnreachable(false);
    if (localStorage.getItem('token')) {
      try {
        // Attempt to fetch profile to validate token
        const response = await api.get<User>('/settings/profile');
        setUser(response.data);
      } catch (error: any) {
        console.error('Session verification failed', error);
        // 401: the token is invalid. 404: the account no longer exists.
        // Anything else says nothing about the session, so keep the token.
        if ([401, 404].includes(error.response?.status)) {
          localStorage.removeItem('token');
          setUser(null);
        } else {
          setIsUnreachable(true);
        }
      }
    }
    setIsLoading(false);
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await api.post<AuthResponse>('/auth/login', { email, password });
    const { accessToken, user } = response.data;
    localStorage.setItem('token', accessToken);
    setUser(user);
  };

  const register = async (email: string, password: string, inviteToken?: string) => {
    const url = inviteToken ? `/auth/register?invite=${inviteToken}` : '/auth/register';
    await api.post(url, { email, password });
    // Auto-login after registration
    await login(email, password);
  };

  const logout = () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout, refreshUser }}>
      {isUnreachable ? (
        <div className="flex flex-col items-center justify-center min-h-screen space-y-4 px-4 text-center">
          <p className="text-slate-600">The server cannot be reached. You are still logged in.</p>
          <Button onClick={checkAuth}>Try again</Button>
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

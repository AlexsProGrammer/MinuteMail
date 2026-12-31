import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import Button from '../components/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../utils/errors';
import { MIN_PASSWORD_LENGTH, PASSWORD_RULE } from '../utils/password';
import { useTitle } from '../hooks/useTitle';

const ResetPassword: React.FC = () => {
  useTitle('New password');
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
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }
    if (password !== confirmation) {
      setError('Passwords do not match');
      return;
    }
    setIsLoading(true);
    try {
      await api.post('/auth/reset-password', { token, password });
      setDone(true);
      // Every session has ended, also one of this browser.
      await refreshUser();
    } catch (err) {
      setError(errorMessage(err, 'Could not set the password. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">Set a New Password</CardTitle>
        </CardHeader>
        <CardContent>
          {done ? (
            <div className="text-center space-y-3">
              <p role="status" className="text-sm text-slate-600">
                Your password is changed. You are logged out on all devices.
              </p>
              <Link to="/login" className="text-blue-600 font-medium underline">Log in</Link>
            </div>
          ) : !token ? (
            <p className="text-sm text-slate-600">This link is incomplete.</p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Input
                id="password"
                type="password"
                label="New Password"
                hint={PASSWORD_RULE}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Input
                id="confirm-password"
                type="password"
                label="Confirm New Password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                required
              />
              {error && <div role="alert" className="text-sm text-red-700 font-medium">{error}</div>}
              <Button type="submit" className="w-full" isLoading={isLoading}>Set Password</Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default ResetPassword;

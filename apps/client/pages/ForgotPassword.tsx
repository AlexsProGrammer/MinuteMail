import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/axios';
import Button from '../components/Button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import { useConfig } from '../context/ConfigContext';
import { errorMessage } from '../utils/errors';
import { useTitle } from '../hooks/useTitle';

const ForgotPassword: React.FC = () => {
  useTitle('Forgot password');
  const { mailEnabled } = useConfig();
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.post<{ message: string }>('/auth/forgot-password', { email });
      setAnswer(response.data.message);
    } catch (err) {
      setError(errorMessage(err, 'Could not send the request. Please try again.'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">Forgot Password</CardTitle>
        </CardHeader>
        <CardContent>
          {!mailEnabled ? (
            <p className="text-sm text-slate-600">
              This server sends no email. Ask the administrator for a link to set a new password.
            </p>
          ) : answer ? (
            <p role="status" className="text-sm text-slate-600">{answer}</p>
          ) : (
            <form className="space-y-4" onSubmit={handleSubmit}>
              <Input
                id="email"
                type="email"
                label="Email Address"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              {error && <div role="alert" className="text-sm text-red-700 font-medium">{error}</div>}
              <Button type="submit" className="w-full" isLoading={isLoading}>Send Link</Button>
            </form>
          )}
          <div className="mt-4 text-center text-sm">
            <Link to="/login" className="text-blue-600 font-medium hover:underline">Back to login</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default ForgotPassword;

import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import { errorMessage } from '../utils/errors';
import { afterLogin } from '../utils/redirect';
import { useTitle } from '../hooks/useTitle';

const Login: React.FC = () => {
  useTitle('Log in');
  const { registrationOpen, mailEnabled } = useConfig();
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;

    if (!email || !password) {
      setError("Please fill in all fields");
      setIsLoading(false);
      return;
    }

    try {
      await login(email, password);
    } catch (err) {
      setError(errorMessage(err, "Invalid email or password"));
    } finally {
      setIsLoading(false);
    }
  };

  // Also right after a successful login.
  if (user) {
    const target = afterLogin(location.state);
    return <Navigate to={target} state={target.state} replace />;
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">Welcome Back</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input id="email" name="email" type="email" label="Email Address" placeholder="you@example.com" autoComplete="username" />
            <Input id="password" name="password" type="password" label="Password" placeholder="••••••••" autoComplete="current-password" />
            {error && <div role="alert" className="text-sm text-red-700 font-medium">{error}</div>}
            <Button type="submit" className="w-full" isLoading={isLoading}>Sign In</Button>
          </form>
          {mailEnabled && (
            <div className="mt-4 text-center text-sm">
              <Link to="/forgot-password" className="text-blue-600 hover:underline">Forgot your password?</Link>
            </div>
          )}
          {registrationOpen && (
            <div className="mt-4 text-center text-sm">
              <span className="text-slate-500">Don't have an account? </span>
              <button onClick={() => navigate('/register', { state: location.state })} className="text-blue-600 font-medium underline">
                Sign Up
              </button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Login;

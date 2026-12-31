import React, { useState, useEffect } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import { useConfig } from '../context/ConfigContext';
import { errorMessage } from '../utils/errors';
import { afterLogin } from '../utils/redirect';
import { MIN_PASSWORD_LENGTH, PASSWORD_RULE } from '../utils/password';
import { useTitle } from '../hooks/useTitle';

const Register: React.FC = () => {
  useTitle('Sign up');
  const { registrationOpen: isRegistrationAllowed } = useConfig();
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Get invite token from URL
  const inviteToken = searchParams.get('invite');
  const [inviteValid, setInviteValid] = useState<boolean | null>(null);
  const [inviteEmail, setInviteEmail] = useState<string | null>(null);

  // Validate invite token on component mount
  useEffect(() => {
    if (inviteToken) {
      validateInvite();
    }
  }, [inviteToken]);

  const validateInvite = async () => {
    try {
      const response = await api.get<{ valid: boolean; email?: string; reason?: string }>(
        `/invites/validate/${inviteToken}`
      );
      setInviteValid(response.data.valid);
      if (response.data.email) {
        setInviteEmail(response.data.email);
      }
      if (!response.data.valid) {
        setError(response.data.reason || 'Invalid invite link');
      }
    } catch {
      setInviteValid(false);
      setError('Failed to validate invite link');
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);

    const formData = new FormData(e.currentTarget);
    const email = formData.get('email') as string;
    const password = formData.get('password') as string;
    const confirmPassword = formData.get('confirm-password') as string;

    if (!email || !password) {
      setError("Please fill in all fields");
      setIsLoading(false);
      return;
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setIsLoading(false);
      return;
    }

    try {
      await register(email, password, inviteToken || undefined);
    } catch (err) {
      // 401: the registration was accepted, but the login failed. The address was taken.
      setError(
        (err as { response?: { status?: number } }).response?.status === 401
          ? 'You could not be logged in. This address may already have an account.'
          : errorMessage(err, 'Registration failed. Please try again.'),
      );
    } finally {
      setIsLoading(false);
    }
  };

  // Also right after a successful registration.
  if (user) {
    const target = afterLogin(location.state);
    return <Navigate to={target} state={target.state} replace />;
  }

  // Show closed message only if registration is disabled AND no valid invite
  if (!isRegistrationAllowed && !inviteToken) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md">
           <CardContent className="pt-6 text-center">
             <h1 className="text-xl font-bold text-slate-800">Registration Closed</h1>
             <p className="text-slate-500 mt-2">New user registration is currently disabled by the administrator.</p>
             <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>Return Home</Button>
           </CardContent>
        </Card>
      </div>
    );
  }

  // Show invalid invite message
  if (inviteToken && inviteValid === false) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="w-full max-w-md">
           <CardContent className="pt-6 text-center">
             <h1 className="text-xl font-bold text-slate-800">Invalid Invite</h1>
             <p className="text-slate-500 mt-2">{error || 'This invite link is invalid or has expired.'}</p>
             <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>Return Home</Button>
           </CardContent>
        </Card>
      </div>
    );
  }

  // Show loading while validating invite
  if (inviteToken && inviteValid === null) {
    return (
      <Spinner label="Checking the invite" className="items-center min-h-[60vh]" />
    );
  }

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle as="h1" className="text-center">Create an Account</CardTitle>
          {inviteToken && inviteValid && (
            <p className="text-center text-sm text-green-700 mt-2">
              ✓ You're registering with a valid invite link
            </p>
          )}
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input 
              id="email" 
              name="email" 
              type="email" 
              label="Email Address" 
              autoComplete="username"
              placeholder="you@example.com"
              defaultValue={inviteEmail || ''}
              readOnly={!!inviteEmail}
              className={inviteEmail ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : undefined}
            />
            <Input id="password" name="password" type="password" label="Password" placeholder="••••••••" autoComplete="new-password" hint={PASSWORD_RULE} />
            <Input id="confirm-password" name="confirm-password" type="password" label="Confirm Password" placeholder="••••••••" autoComplete="new-password" />
            {error && <div role="alert" className="text-sm text-red-700 font-medium">{error}</div>}
            <Button type="submit" className="w-full" isLoading={isLoading}>Sign Up</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};

export default Register;

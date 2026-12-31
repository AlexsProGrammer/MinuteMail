import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Card, CardContent } from '../components/Card';
import Button from '../components/Button';
import Spinner from '../components/Spinner';
import api from '../api/axios';
import { CheckCircle, XCircle } from 'lucide-react';
import { errorMessage } from '../utils/errors';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../hooks/useTitle';

const VerifyEmail: React.FC = () => {
  useTitle('Verify address');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');

  const token = searchParams.get('token');

  // A link works only once, so it must not be sent twice (React runs effects twice in development).
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('No verification token provided');
      return;
    }
    if (sent.current === token) return;
    sent.current = token;
    verifyEmail();
  }, [token]);

  const verifyEmail = async () => {
    try {
      await api.post('/auth/verify-email', { token });
      setStatus('success');
      setMessage('Your email address is confirmed.');
      await refreshUser();
    } catch (error) {
      setStatus('error');
      setMessage(errorMessage(error, 'Failed to verify email'));
    }
  };

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <Card className="w-full max-w-md">
        <CardContent className="pt-6 text-center">
          {status === 'loading' && (
            <>
              <Spinner label="Verifying" className="mb-4" />
              <h1 className="text-xl font-bold text-slate-800">Verifying your email...</h1>
              <p className="text-slate-500 mt-2">Please wait while we verify your email address.</p>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle className="h-12 w-12 text-green-600 mx-auto mb-4" />
              <h1 className="text-xl font-bold text-slate-800">Email Verified!</h1>
              <p className="text-slate-500 mt-2">{message}</p>
              <Button className="mt-4" onClick={() => navigate('/dashboard')}>
                Go to Dashboard
              </Button>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="h-12 w-12 text-red-600 mx-auto mb-4" />
              <h1 className="text-xl font-bold text-slate-800">Verification Failed</h1>
              <p className="text-slate-500 mt-2">{message}</p>
              <Button variant="outline" className="mt-4" onClick={() => navigate('/')}>
                Return Home
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default VerifyEmail;

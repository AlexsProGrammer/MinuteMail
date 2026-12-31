import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import { ArrowRight, ShieldCheck, Zap, Clock } from 'lucide-react';
import api from '../api/axios';
import toast from 'react-hot-toast';
import { errorMessage } from '../utils/errors';
import { Alias } from '../types';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';

const Home: React.FC = () => {
  const { registrationOpen, aliasGraceHours } = useConfig();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(false);

  const createAlias = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await api.post<Alias>('/aliases');
      navigate(`/inbox/${response.data.id}`);
    } catch (error) {
      console.error("Failed to create alias", error);
      toast.error(errorMessage(error, "Failed to create temporary email. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  // Back from the login that the button asked for.
  const requested = !!user && !!location.state?.createAlias;
  const started = useRef(false);
  useEffect(() => {
    if (!requested || started.current) return;
    started.current = true;
    // Forget the request, so that "back" or a reload does not create another one.
    navigate('/', { replace: true });
    createAlias();
  }, [requested, navigate, createAlias]);

  const handleCreate = () => {
    if (user) return createAlias();
    navigate('/login', { state: { from: { pathname: '/', state: { createAlias: true } } } });
  };

  return (
    <div className="flex flex-col items-center justify-center space-y-12 py-12">
      <section className="text-center space-y-6 max-w-3xl">
        <h1 className="text-4xl md:text-6xl font-extrabold text-slate-900 tracking-tight">
          Disposable Email, <br />
          <span className="text-blue-600">Reimagined.</span>
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          Secure, private, and real-time. Generate a temporary email in seconds and keep your real inbox clean from spam.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" onClick={handleCreate} isLoading={isLoading} className="w-full sm:w-auto">
            Create Temporary Email <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          {registrationOpen && (
            <Button variant="outline" size="lg" onClick={() => navigate('/register')} className="w-full sm:w-auto">
              Create Account
            </Button>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-5xl">
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center mb-4">
            <Zap className="h-6 w-6 text-blue-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">Real-Time Sync</h3>
          <p className="text-slate-500">Emails arrive instantly via WebSocket connection. No page refreshes needed.</p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center mb-4">
            <ShieldCheck className="h-6 w-6 text-green-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">Spam Protection</h3>
          <p className="text-slate-500">Keep your primary email safe. Use our aliases for signups and untrusted sites.</p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center mb-4">
            <Clock className="h-6 w-6 text-purple-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">Extended Duration</h3>
          <p className="text-slate-500">Addresses last one hour. Extend them as needed, up to three months. Emails are deleted with their
            address, {aliasGraceHours} hours after it expired.</p>
        </div>
      </section>
    </div>
  );
};

export default Home;

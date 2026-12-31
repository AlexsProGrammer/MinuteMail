import React from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import { ArrowRight, ShieldCheck, Zap, Clock } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import { useAuth } from '../context/AuthContext';
import { useTitle } from '../hooks/useTitle';

const Home: React.FC = () => {
  const { registrationOpen, aliasGraceHours } = useConfig();
  const navigate = useNavigate();
  const { user } = useAuth();
  useTitle();

  const start = () => navigate(user ? '/dashboard' : registrationOpen ? '/register' : '/login');

  return (
    <div className="flex flex-col items-center justify-center space-y-12 py-12">
      <section className="text-center space-y-6 max-w-3xl">
        <h1 className="text-4xl md:text-6xl font-extrabold text-slate-900 tracking-tight">
          Disposable Email, <br />
          <span className="text-blue-600">Reimagined.</span>
        </h1>
        <p className="text-lg text-slate-600 max-w-2xl mx-auto">
          Temporary addresses that receive real email, as it arrives. Give one out instead of your own.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button size="lg" onClick={start} className="w-full sm:w-auto">
            Get started <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          {!user && registrationOpen && (
            <Button variant="outline" size="lg" onClick={() => navigate('/login')} className="w-full sm:w-auto">
              Log in
            </Button>
          )}
        </div>
        {!user && !registrationOpen && (
          <p className="text-sm text-slate-500">
            Registration is closed. To create an account you need an invite link from the administrator.
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-5xl">
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-blue-100 flex items-center justify-center mb-4">
            <Zap className="h-6 w-6 text-blue-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">Real-Time Sync</h3>
          <p className="text-slate-500">Emails appear as they arrive. No page reloads needed.</p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-green-100 flex items-center justify-center mb-4">
            <ShieldCheck className="h-6 w-6 text-green-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">Spam Protection</h3>
          <p className="text-slate-500">
            Spam stays away from your real address. MinuteMail does not filter spam: what is sent to an address arrives
            there.
          </p>
        </div>
        <div className="flex flex-col items-center text-center p-6 rounded-xl bg-white shadow-xs border border-slate-100">
          <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center mb-4">
            <Clock className="h-6 w-6 text-purple-600" />
          </div>
          <h3 className="text-xl font-bold mb-2">As Long as You Need</h3>
          <p className="text-slate-500">
            Choose 10 minutes, 1 hour, 1 day or 1 week, and extend up to 90 days ahead. Emails are deleted with their
            address, {aliasGraceHours} hours after it expired.
          </p>
        </div>
      </section>
    </div>
  );
};

export default Home;

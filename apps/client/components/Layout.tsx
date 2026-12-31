import React from 'react';
import { Outlet, Link, useNavigate } from 'react-router-dom';
import { Mail, User as UserIcon, LogOut, Settings, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import Button from './Button';
import ExpiryWarnings from './ExpiryWarnings';

const Layout: React.FC = () => {
  const { registrationOpen, legal } = useConfig();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      return; // Reported by logout; still logged in.
    }
    // Replaces the redirect of a protected page, so that the next login does not return there.
    navigate('/login', { replace: true });
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-2 text-primary hover:text-blue-700 transition-colors">
            <Mail className="h-6 w-6" />
            <span className="text-xl font-bold tracking-tight">MinuteMail</span>
          </Link>

          <nav className="flex items-center space-x-4">
            {user ? (
              <>
                <Link to="/dashboard" className="flex items-center text-sm font-medium text-slate-600 hover:text-slate-900">
                  <UserIcon className="h-4 w-4 mr-2" />
                  Dashboard
                </Link>
                {user.isMasterAdmin && (
                  <Link to="/admin" className="flex items-center text-sm font-medium text-slate-600 hover:text-slate-900">
                    <Shield className="h-4 w-4 mr-2" />
                    Admin
                  </Link>
                )}
                <Link to="/settings" className="flex items-center text-sm font-medium text-slate-600 hover:text-slate-900">
                  <Settings className="h-4 w-4 mr-2" />
                  Settings
                </Link>
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut className="h-4 w-4 mr-2" />
                  Logout
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" className="text-sm font-medium text-slate-600 hover:text-slate-900">
                  Login
                </Link>
                {registrationOpen && (
                  <Link to="/register" className="text-sm font-medium px-4 py-2 bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors">
                    Sign Up
                  </Link>
                )}
              </>
            )}
          </nav>
        </div>
      </header>

      {user && <ExpiryWarnings />}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 overflow-auto min-h-0 flex flex-col">
        <Outlet />
      </main>

      <footer className="bg-slate-50 border-t border-slate-200 mt-auto">
        <div className="max-w-7xl mx-auto px-4 py-6 text-center text-slate-500 text-sm">
          &copy; {new Date().getFullYear()} MinuteMail. Temporary email addresses.
          <Link to="/about" className="ml-4 underline">About</Link>
          {legal.privacy && (
            <Link to="/privacy" className="ml-4 underline">Privacy</Link>
          )}
          {legal.imprint && (
            <Link to="/imprint" className="ml-4 underline">Imprint</Link>
          )}
        </div>
      </footer>
    </div>
  );
};

export default Layout;

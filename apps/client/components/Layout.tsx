import React from 'react';
import { Outlet, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Mail, User as UserIcon, LogOut, Settings, Shield, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import Button from './Button';
import ExpiryWarnings from './ExpiryWarnings';
import LegalLinks from './LegalLinks';
import LiveNotices from './LiveNotices';

/** Everywhere else, the legal links are in the settings. */
const FOOTER_PAGES = ['/', '/about', '/login', '/privacy', '/imprint'];

// Below 640 px only the icon is left, and the label names it.
const navLink =
  'flex items-center justify-center text-sm font-medium text-slate-600 hover:text-slate-900 aria-[current=page]:text-blue-700 aria-[current=page]:underline underline-offset-8 max-sm:min-w-11 min-h-11';
const label = 'ml-2 max-sm:hidden';
const sides =
  'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]';

const Layout: React.FC = () => {
  const { registrationOpen } = useConfig();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hasFooter = FOOTER_PAGES.includes(pathname);

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      return; // Reported by logout; still logged in.
    }
    // Replaces the redirect of a protected page, so that the next login does not return there.
    navigate('/login', { replace: true });
  };

  /** A link to "#main" would change the route. */
  const skipToContent = (event: React.MouseEvent) => {
    event.preventDefault();
    document.getElementById('main')?.focus();
  };

  return (
    <div className="h-dvh flex flex-col overflow-hidden">
      <a
        href="#main"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className={`max-w-7xl mx-auto h-16 flex items-center justify-between gap-2 ${sides}`}>
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-blue-600 hover:text-blue-700 transition-colors min-h-11 min-w-11"
          >
            <Mail className="h-6 w-6" aria-hidden />
            <span className="text-xl font-bold tracking-tight whitespace-nowrap max-sm:sr-only">MinuteMail</span>
          </Link>

          <nav aria-label="Main" className="flex items-center gap-1 sm:gap-4">
            {user ? (
              <>
                <NavLink to="/dashboard" aria-label="Dashboard" className={navLink}>
                  <UserIcon className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>Dashboard</span>
                </NavLink>
                {user.isMasterAdmin && (
                  <NavLink to="/admin" aria-label="Admin" className={navLink}>
                    <Shield className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                    <span className={label}>Admin</span>
                  </NavLink>
                )}
                <NavLink to="/settings" aria-label="Settings" className={navLink}>
                  <Settings className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>Settings</span>
                </NavLink>
                <Button variant="ghost" size="sm" aria-label="Logout" onClick={handleLogout}>
                  <LogOut className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>Logout</span>
                </Button>
              </>
            ) : (
              <>
                <NavLink to="/login" aria-label="Login" className={navLink}>
                  <LogIn className="h-5 w-5 sm:hidden" aria-hidden />
                  <span className="max-sm:hidden">Login</span>
                </NavLink>
                {registrationOpen && (
                  <NavLink
                    to="/register"
                    className="flex items-center min-h-11 sm:min-h-0 text-sm font-medium px-4 py-2 bg-slate-900 text-white rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    Sign Up
                  </NavLink>
                )}
              </>
            )}
          </nav>
        </div>
      </header>

      {user && <ExpiryWarnings />}
      {user && <LiveNotices />}

      <main
        id="main"
        tabIndex={-1}
        className={`flex-1 max-w-7xl w-full mx-auto py-4 sm:py-8 overflow-auto min-h-0 flex flex-col ${sides} ${hasFooter ? '' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}`}
      >
        <Outlet />
      </main>

      {hasFooter && (
        <footer className="bg-slate-50 border-t border-slate-200 mt-auto pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-7xl mx-auto px-4 py-2 sm:py-6 flex flex-wrap items-center justify-center gap-x-4 text-center text-slate-600 text-sm">
            <span>&copy; {new Date().getFullYear()} MinuteMail. Temporary email addresses.</span>
            <Link to="/about" className="underline inline-flex items-center max-sm:min-h-11">About</Link>
            <LegalLinks />
          </div>
        </footer>
      )}
    </div>
  );
};

export default Layout;

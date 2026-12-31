import React from 'react';
import { Outlet, Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Mail, User as UserIcon, LogOut, Settings, Shield, LogIn } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';
import Button from './Button';
import ExpiryWarnings from './ExpiryWarnings';
import LegalLinks from './LegalLinks';
import LiveNotices from './LiveNotices';
import { useTranslation } from 'react-i18next';

/** Everywhere else, the legal links are in the settings. */
const FOOTER_PAGES = ['/', '/about', '/login', '/privacy', '/imprint'];

// Below 640 px only the icon is left, and the label names it.
const navLink =
  'flex items-center justify-center text-sm font-medium text-fg-muted hover:text-fg aria-[current=page]:text-link aria-[current=page]:underline underline-offset-8 max-sm:min-w-11 min-h-11';
const label = 'ml-2 max-sm:hidden';
const sides =
  'pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]';

const Layout: React.FC = () => {
  const { t } = useTranslation();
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
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[60] focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow-lg"
      >
        {t('nav.skip')}
      </a>
      <header className="bg-surface border-b border-line sticky top-0 z-50 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className={`max-w-7xl mx-auto h-16 flex items-center justify-between gap-2 ${sides}`}>
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-link hover:text-link-strong transition-colors min-h-11 min-w-11"
          >
            <Mail className="h-6 w-6" aria-hidden />
            <span className="text-xl font-bold tracking-tight whitespace-nowrap max-sm:sr-only">MinuteMail</span>
          </Link>

          <nav aria-label={t('nav.main')} className="flex items-center gap-1 sm:gap-4">
            {user ? (
              <>
                <NavLink to="/dashboard" aria-label={t('common.dashboard')} className={navLink}>
                  <UserIcon className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>{t('common.dashboard')}</span>
                </NavLink>
                {user.isMasterAdmin && (
                  <NavLink to="/admin" aria-label={t('common.admin')} className={navLink}>
                    <Shield className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                    <span className={label}>{t('common.admin')}</span>
                  </NavLink>
                )}
                <NavLink to="/settings" aria-label={t('common.settings')} className={navLink}>
                  <Settings className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>{t('common.settings')}</span>
                </NavLink>
                <Button variant="ghost" size="sm" aria-label={t('nav.logout')} onClick={handleLogout}>
                  <LogOut className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden />
                  <span className={label}>{t('nav.logout')}</span>
                </Button>
              </>
            ) : (
              <>
                <NavLink to="/login" aria-label={t('nav.login')} className={navLink}>
                  <LogIn className="h-5 w-5 sm:hidden" aria-hidden />
                  <span className="max-sm:hidden">{t('nav.login')}</span>
                </NavLink>
                {registrationOpen && (
                  <NavLink
                    to="/register"
                    className="flex items-center min-h-11 sm:min-h-0 text-sm font-medium px-4 py-2 bg-fg text-surface rounded-md hover:bg-fg-soft transition-colors whitespace-nowrap"
                  >
                    {t('common.signUp')}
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
        <footer className="bg-page border-t border-line mt-auto pb-[env(safe-area-inset-bottom)]">
          <div className="max-w-7xl mx-auto px-4 py-2 sm:py-6 flex flex-wrap items-center justify-center gap-x-4 text-center text-fg-muted text-sm">
            <span>{t('nav.footer', { year: new Date().getFullYear() })}</span>
            <Link to="/about" className="underline inline-flex items-center max-sm:min-h-11">{t('common.about')}</Link>
            <LegalLinks />
          </div>
        </footer>
      )}
    </div>
  );
};

export default Layout;

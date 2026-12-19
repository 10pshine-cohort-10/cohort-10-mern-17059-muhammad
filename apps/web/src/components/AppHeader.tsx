import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../features/auth/context/AuthContext';

const navLinkClassName = ({ isActive }: { isActive: boolean }): string =>
  `rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 ${
    isActive
      ? 'bg-sky-50 text-sky-800'
      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;

export function AppHeader() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setSigningOut(true);

    try {
      await logout();
      toast.success('You have been signed out.');
    } catch {
      toast.error(
        'You were signed out on this device, but the server could not be reached to end the session.',
      );
    } finally {
      setSigningOut(false);
    }

    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          to="/notes"
          className="flex items-center gap-3 rounded-lg text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-sm font-bold text-white"
          >
            N
          </span>
          <span className="font-semibold tracking-tight">Notes App</span>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-2">
          <NavLink to="/notes" className={navLinkClassName}>
            Notes
          </NavLink>
          <NavLink to="/profile" className={navLinkClassName}>
            Profile
          </NavLink>
          <button
            type="button"
            onClick={() => {
              void handleLogout();
            }}
            disabled={signingOut}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </nav>
      </div>
    </header>
  );
}

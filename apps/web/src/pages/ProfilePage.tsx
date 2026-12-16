import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '../features/auth/context/AuthContext';

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date);
}

export function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  if (user === null) {
    return null;
  }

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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3 text-slate-900">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-sm font-bold text-white"
            >
              N
            </span>
            <span className="font-semibold tracking-tight">Notes App</span>
          </Link>

          <button
            type="button"
            onClick={() => {
              void handleLogout();
            }}
            disabled={signingOut}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">
            Account
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Welcome, {user.name}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            You are signed in. Your account details are shown below.
          </p>
        </div>

        <section
          aria-labelledby="profile-details-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2
            id="profile-details-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Profile details
          </h2>

          <dl className="mt-5 divide-y divide-slate-100">
            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-sm font-medium text-slate-500">Name</dt>
              <dd className="text-sm text-slate-900 sm:col-span-2">{user.name}</dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-sm font-medium text-slate-500">Email</dt>
              <dd className="break-all text-sm text-slate-900 sm:col-span-2">
                {user.email}
              </dd>
            </div>
            <div className="grid gap-1 py-3 sm:grid-cols-3 sm:gap-4">
              <dt className="text-sm font-medium text-slate-500">Member since</dt>
              <dd className="text-sm text-slate-900 sm:col-span-2">
                {formatDate(user.createdAt)}
              </dd>
            </div>
          </dl>
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Notes workspace</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Your notes dashboard and editor will be added in the next milestone. Your
            session is ready for them.
          </p>
        </section>
      </main>
    </div>
  );
}

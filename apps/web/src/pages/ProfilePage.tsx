import { Link } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { useAuth } from '../features/auth/context/AuthContext';

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(date);
}

export function ProfilePage() {
  const { user } = useAuth();

  if (user === null) {
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />

      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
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
            Your notes are private to your account. Open the dashboard to create, edit, or
            remove notes.
          </p>
          <Link
            to="/notes"
            className="mt-4 inline-flex w-fit items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Open notes
          </Link>
        </section>
      </main>
    </div>
  );
}

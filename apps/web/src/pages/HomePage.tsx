import { Link } from 'react-router-dom';
import { BackendStatusCard } from '../features/health/components/BackendStatusCard';
import { useAuth } from '../features/auth/context/AuthContext';

const features = [
  {
    title: 'Rich-text notes',
    description:
      'Write formatted notes with headings, lists, and links using a focused editor.',
  },
  {
    title: 'Tags and filters',
    description:
      'Group related notes with tags, then narrow them down with search and filters.',
  },
  {
    title: 'Import and export',
    description:
      'Bring notes in from structured JSON and export your collection at any time.',
  },
];

export function HomePage() {
  const { status, user } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="flex items-center gap-3 text-slate-900">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500 text-sm font-bold text-white"
            >
              N
            </span>
            <span className="font-semibold tracking-tight">Notes App</span>
          </Link>

          <nav aria-label="Account" className="flex items-center gap-3">
            {status === 'authenticated' ? (
              <Link
                to="/profile"
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
              >
                {user?.name.split(' ')[0] ?? 'My account'}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
                >
                  Create account
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-14 sm:py-20">
        <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">
              Private notes workspace
            </p>
            <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Think clearly. Write freely. Keep it organized.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-slate-600">
              Notes App gives you a private, focused space for rich-text notes. Sign in to
              manage your own notes with tags, search, filtering, pinning, archiving, and
              JSON import/export.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {status === 'authenticated' ? (
                <Link
                  to="/profile"
                  className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700"
                >
                  Open your account
                </Link>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700"
                  >
                    Create an account
                  </Link>
                  <Link
                    to="/login"
                    className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>

            <dl className="mt-12 grid gap-6 sm:grid-cols-3">
              {features.map((feature) => (
                <div key={feature.title}>
                  <dt className="text-sm font-semibold text-slate-900">{feature.title}</dt>
                  <dd className="mt-1.5 text-sm leading-6 text-slate-600">
                    {feature.description}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="space-y-4">
            <BackendStatusCard />
            <p className="px-1 text-xs leading-5 text-slate-500">
              Authentication is protected with short-lived access tokens kept in memory and
              rotating refresh tokens in an HttpOnly cookie.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

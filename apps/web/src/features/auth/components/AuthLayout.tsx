import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

interface AuthLayoutProps {
  children: ReactNode;
  footer: ReactNode;
  subtitle: string;
  title: string;
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500 text-sm font-bold text-white shadow-sm"
    >
      N
    </span>
  );
}

export function AuthLayout({ children, footer, subtitle, title }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden overflow-hidden bg-slate-900 px-12 py-14 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-sky-500/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl"
        />

        <Link to="/" className="relative flex w-fit items-center gap-3 text-white">
          <BrandMark />
          <span className="text-lg font-semibold tracking-tight">Notes App</span>
        </Link>

        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
            Private by design
          </p>
          <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            A calm place for the ideas worth keeping.
          </h2>
          <p className="mt-4 text-base leading-7 text-slate-300">
            Write, organize, and revisit your notes with rich text, tags, search, and
            import/export tools built for focused work.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            <li className="flex items-center gap-3">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Your notes stay private to your account.
            </li>
            <li className="flex items-center gap-3">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Sessions stay secure with short-lived tokens.
            </li>
            <li className="flex items-center gap-3">
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-sky-400" />
              Everything works smoothly on desktop and mobile.
            </li>
          </ul>
        </div>

        <p className="relative text-xs text-slate-400">
          Notes App — secure personal notes.
        </p>
      </aside>

      <main className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <Link
            to="/"
            className="mb-8 inline-flex items-center gap-3 text-slate-900 lg:hidden"
          >
            <BrandMark />
            <span className="text-lg font-semibold tracking-tight">Notes App</span>
          </Link>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>

          <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>
        </div>
      </main>
    </div>
  );
}

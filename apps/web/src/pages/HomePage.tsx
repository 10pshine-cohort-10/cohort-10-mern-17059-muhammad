import { BackendStatusCard } from '../features/health/components/BackendStatusCard';

export function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center px-6 py-12">
      <header className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">
          Notes App
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Frontend foundation
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
          The React application, routing, styling, and centralized API client are ready.
          Authentication and notes screens will be added in the next milestones.
        </p>
      </header>

      <BackendStatusCard />
    </main>
  );
}

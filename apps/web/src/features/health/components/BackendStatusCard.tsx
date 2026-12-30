import { useBackendHealth } from '../hooks/use-backend-health';

function formatTimestamp(value: string): string {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatUptime(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  return `${minutes}m ${remainingSeconds}s`;
}

export function BackendStatusCard() {
  const health = useBackendHealth();

  return (
    <section
      aria-labelledby="backend-status-heading"
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="backend-status-heading" className="text-lg font-semibold text-slate-900">
            Backend connection
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            This check confirms that the frontend can reach the Notes App API.
          </p>
        </div>
        <span
          aria-hidden="true"
          className={`mt-1 h-3 w-3 shrink-0 rounded-full ${
            health.status === 'online'
              ? 'bg-emerald-500'
              : health.status === 'offline'
                ? 'bg-rose-500'
                : 'bg-amber-400'
          }`}
        />
      </div>

      <div className="mt-5">
        {health.status === 'checking' && (
          <p role="status" className="text-sm font-medium text-slate-700">
            Checking the backend connection…
          </p>
        )}

        {health.status === 'online' && (
          <div role="status" className="space-y-1 text-sm text-slate-700">
            <p className="font-semibold text-emerald-700">Connected</p>
            <p>API health reported at {formatTimestamp(health.health.timestamp)}.</p>
            <p>Server uptime: {formatUptime(health.health.uptimeSeconds)}.</p>
          </div>
        )}

        {health.status === 'offline' && (
          <div role="alert" className="text-sm text-rose-700">
            <p className="font-semibold">Not connected</p>
            <p className="mt-1">{health.message}</p>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={health.refresh}
        disabled={health.status === 'checking'}
        className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {health.status === 'checking' ? 'Checking…' : 'Check again'}
      </button>
    </section>
  );
}

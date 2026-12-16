interface AppEnvironment {
  apiBaseUrl: string;
}

function readApiBaseUrl(): string {
  const configured: unknown = import.meta.env.VITE_API_BASE_URL;

  if (typeof configured !== 'string' || configured.trim().length === 0) {
    throw new Error(
      'VITE_API_BASE_URL is not configured. Copy apps/web/.env.example to apps/web/.env and set the API base URL.',
    );
  }

  const value = configured.trim().replace(/\/+$/, '');

  try {
    new URL(value);
  } catch {
    throw new Error('VITE_API_BASE_URL must be an absolute http(s) URL.');
  }

  return value;
}

export const env: AppEnvironment = {
  apiBaseUrl: readApiBaseUrl(),
};

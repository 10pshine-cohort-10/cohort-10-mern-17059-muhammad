interface FullPageLoaderProps {
  message: string;
}

export function FullPageLoader({ message }: FullPageLoaderProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
      <div role="status" className="flex flex-col items-center gap-4 text-center">
        <span
          aria-hidden="true"
          className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-sky-600"
        />
        <p className="text-sm font-medium text-slate-700">{message}</p>
      </div>
    </main>
  );
}

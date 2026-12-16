import type { ReactNode } from 'react';

interface FormAlertProps {
  children: ReactNode;
  tone?: 'error' | 'info';
}

export function FormAlert({ children, tone = 'error' }: FormAlertProps) {
  const styles =
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-800'
      : 'border-sky-200 bg-sky-50 text-sky-800';

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-3.5 py-3 text-sm leading-6 ${styles}`}
    >
      {children}
    </div>
  );
}

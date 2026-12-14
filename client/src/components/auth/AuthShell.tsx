import type { ReactNode } from 'react';
import { cx } from '../../lib/utils';

export const inputClass = (error?: string) => cx(
  'w-full rounded-lg border px-3.5 py-2.5 text-sm transition focus:outline-none focus:ring-2',
  error ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20' : 'border-slate-200 focus:border-emerald-500 focus:ring-emerald-500/20',
);

export interface AuthShellProps {
  title: string;
  subtitle: string;
  icon: ReactNode;
  children: ReactNode;
}

/** Shared card shell for the customer-facing auth pages (sign in, register, reset, verify). */
export function AuthShell({ title, subtitle, icon, children }: AuthShellProps) {
  return <div className="mx-auto flex max-w-md flex-col px-4 py-14 sm:px-6">
    <div className="mx-auto w-full rounded-2xl border border-slate-100 bg-white p-7 shadow-sm">
      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">{icon}</span>
      <h1 className="mt-4 text-xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      <div className="mt-6">{children}</div>
      <p className="mt-5 rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-500">Your account is protected by a server-side password hash and secure session cookie.</p>
    </div>
  </div>;
}

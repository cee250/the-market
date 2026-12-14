import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cx } from '../lib/utils';

const inputClass = (error?: string) =>
  cx(
    'w-full rounded-lg border bg-slate-950 px-3.5 py-2.5 text-sm text-white transition placeholder:text-slate-600 focus:outline-none focus:ring-2',
    error
      ? 'border-rose-500 focus:border-rose-400 focus:ring-rose-500/20'
      : 'border-slate-700 focus:border-emerald-400 focus:ring-emerald-400/20',
  );

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!/^\S+@\S+\.\S+$/.test(email.trim()) || password.length < 8) {
      setError('Enter a valid email and a password of at least 8 characters.');
      return;
    }

    setBusy(true);
    try {
      const user = await login(email.trim(), password);

      if (user.role !== 'ADMIN') {
        await logout(user.role === 'VENDOR' ? 'vendor' : undefined);
        setError(user.role === 'VENDOR'
          ? 'That account does not have administrator access. Vendors sign in at /vendor/login.'
          : 'That account does not have administrator access. Customers sign in at /login.');
        return;
      }

      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-12 sm:px-6">
      <div className="mx-auto flex min-h-[calc(100vh-6rem)] max-w-md flex-col justify-center">
        <div className="w-full rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-slate-950 shadow-sm">
              <ShieldCheck size={24} />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">Market control center</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white">Administrator sign in</h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-6 text-slate-400">
            Access vendor operations, catalog management, payments and platform analytics.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-slate-300">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@market.rw"
                autoComplete="username"
                className={inputClass(error)}
              />
            </label>
            <div className="block">
              <label htmlFor="admin-password" className="mb-1.5 block text-sm font-medium text-slate-300">Password</label>
              <div className="relative">
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className={cx(inputClass(error), 'pr-12')}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-400 transition hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {error && <p className="text-sm text-rose-300" role="alert">{error}</p>}
            <button
              disabled={busy}
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60"
            >
              <ShieldCheck size={16} />
              {busy ? 'Verifying…' : 'Sign in to the control center'}
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4 text-xs">
            <div className="flex flex-wrap gap-4">
              <Link to="/vendor/login" className="font-semibold text-slate-400 transition hover:text-white">
                Vendor sign-in
              </Link>
              <Link to="/login" className="font-semibold text-slate-400 transition hover:text-white">
                Customer sign-in
              </Link>
            </div>
            <Link to="/" className="font-semibold text-slate-400 transition hover:text-white">
              Back to storefront
            </Link>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Administrator accounts only. Contact your Market administrator if you need access.
          </p>
        </div>
      </div>
    </div>
  );
}

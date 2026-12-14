import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { cx } from '../../lib/utils';
import { inputClass } from './AuthShell';

export type SignInRole = 'CUSTOMER' | 'VENDOR';

interface SignInFormProps {
  /** Only an account with this role may complete the form. */
  expectedRole: SignInRole;
  /** Read the `redirect` query parameter for post-login navigation (customer flow). */
  usesRedirect?: boolean;
  submitLabel?: string;
}

function vendorDestination(user: { vendorStatus?: string | null }) {
  if (user.vendorStatus === 'ACTIVE') return '/vendor/dashboard';
  if (user.vendorStatus === 'PENDING_PAYMENT') return '/vendor/payment';
  if (user.vendorStatus === 'PENDING_APPROVAL') return '/vendor/entitlement';
  return '/vendor/subscription';
}

/**
 * Role-gated sign-in form. Credentials are validated against the expected role
 * after a successful authentication: a mismatched account's session cookie is
 * cleared immediately instead of being left active, and the user is told which
 * entry point belongs to that account.
 */
export function SignInForm({ expectedRole, usesRedirect = false, submitLabel = 'Sign in' }: SignInFormProps) {
  const [searchParams] = useSearchParams();
  const redirect = usesRedirect ? searchParams.get('redirect') ?? '/' : '/';
  const navigate = useNavigate();
  const { login, logout } = useAuth();
  const { toast } = useToast();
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
      if (user.role !== expectedRole) {
        // Drop the session the server just issued for this account before showing an error.
        await logout(user.role === 'ADMIN' ? 'admin' : user.role === 'VENDOR' ? 'vendor' : undefined);
        setError(expectedRole === 'VENDOR'
          ? 'That account is not a vendor account. Vendors sign in at /vendor/login; customers use /login.'
          : 'That account is not a customer account. Vendors sign in at /vendor/login and administrators at /admin/login.');
        return;
      }
      toast(`Welcome back, ${user.name.split(' ')[0]}!`);
      navigate(expectedRole === 'VENDOR' ? vendorDestination(user) : redirect, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return <form onSubmit={submit} className="space-y-4" noValidate>
    <label className="block"><span className="mb-1.5 block text-sm font-medium text-slate-700">Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" className={inputClass(error)} /></label>
    <div className="block">
      <label htmlFor="login-password" className="mb-1.5 block text-sm font-medium text-slate-700">Password</label>
      <div className="relative">
        <input id="login-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete="current-password" className={cx(inputClass(error), 'pr-12')} />
        <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-400 transition hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500">
          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
    </div>
    {error && <p className="text-sm text-rose-600">{error}</p>}
    <button disabled={busy} type="submit" className="w-full rounded-lg bg-emerald-600 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60">{busy ? 'Signing in…' : submitLabel}</button>
  </form>;
}

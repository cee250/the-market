import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cx } from '../../lib/utils';
import { inputClass as authInputClass } from './AuthShell';

export interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  error?: boolean;
  /** Matches the dark control-center surfaces (admin settings modal). */
  dark?: boolean;
  className?: string;
}

const darkInput = 'w-full rounded-xl border bg-slate-950 px-3 py-3 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-400/60';
const darkToggle = 'absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-slate-500 transition hover:text-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-400/60';
const lightToggle = 'absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-slate-400 transition hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500';

/** Password input with a show/hide toggle; one implementation shared by every form. */
export function PasswordField({ id, label, value, onChange, autoComplete = 'new-password', placeholder, required = false, minLength, error = false, dark = false, className = '' }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const inputClasses = dark
    ? cx(darkInput, error ? 'border-rose-500 focus:border-rose-400' : 'border-slate-700 focus:border-emerald-400')
    : authInputClass(error ? 'Invalid input' : undefined);
  return <div className={cx('block', className)}>
    <label htmlFor={id} className={cx('mb-1.5 block text-sm font-medium', dark ? 'text-slate-300' : 'text-slate-700')}>{label}</label>
    <div className="relative">
      <input id={id} type={visible ? 'text' : 'password'} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} placeholder={placeholder} required={required} minLength={minLength} className={cx(inputClasses, 'pr-12')} />
      <button type="button" onClick={() => setVisible((shown) => !shown)} aria-label={visible ? 'Hide password' : 'Show password'} className={dark ? darkToggle : lightToggle}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  </div>;
}

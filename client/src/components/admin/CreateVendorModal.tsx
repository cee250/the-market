import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import { PasswordField } from '../auth/PasswordField';
import { vendorsApi, type CreateVendorInput } from '../../services/vendors';

export function CreateVendorModal({ onClose, onCreated }: { onClose: () => void; onCreated?: () => void }) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const field = (label: string, value: string, setValue: (value: string) => void, placeholder: string, type = 'text') => (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <input type={type} value={value} onChange={(event) => setValue(event.target.value)} placeholder={placeholder} autoComplete="off" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-400/60" />
    </label>
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2 || businessName.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email.trim()) || phone.trim().length < 3 || location.trim().length < 2 || password.length < 8) {
      setError('Complete all fields, use a valid email, and choose a password of at least 8 characters.');
      return;
    }
    setBusy(true);
    try {
      await vendorsApi.create({ name: name.trim(), businessName: businessName.trim(), email: email.trim(), phone: phone.trim(), location: location.trim(), password } satisfies CreateVendorInput);
      toast('Vendor created. Open vendor management to activate it.');
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create vendor');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="create-vendor-title" onClick={onClose}>
      <form onSubmit={submit} className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="create-vendor-title" className="text-lg font-bold text-white">Create vendor</h2>
            <p className="mt-1 text-sm text-slate-400">The account is created in pending-approval state.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-slate-400 transition hover:text-white"><X size={18} /></button>
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {field('Full name', name, setName, 'Aline Uwase')}
          {field('Business name', businessName, setBusinessName, 'Aline Home Store')}
          {field('Email', email, setEmail, 'vendor@example.com', 'email')}
          {field('Phone', phone, setPhone, '078 812 3456', 'tel')}
          {field('Location', location, setLocation, 'Kigali, Rwanda')}
          <PasswordField id="create-vendor-password" label="Password" value={password} onChange={setPassword} placeholder="At least 8 characters" required minLength={8} dark className="sm:col-span-2" />
        </div>
        {error && <p className="mt-4 rounded-lg border border-rose-900 bg-rose-950/40 px-3 py-2 text-sm text-rose-300">{error}</p>}
        <button disabled={busy} type="submit" className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60">
          {busy ? 'Creating…' : 'Create vendor'}
        </button>
      </form>
    </div>
  );
}

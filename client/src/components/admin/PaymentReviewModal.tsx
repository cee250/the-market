import { useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { paymentsApi, type VendorPayment } from '../../services/payments';

const DAY_MS = 86400000;

function toDateInput(value?: string | null) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

function formatDate(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value));
}

function fromDateInput(value: string) {
  return value ? new Date(`${value}T00:00:00.000Z`).toISOString() : undefined;
}

type Decision = 'VERIFIED' | 'REJECTED' | 'ADJUST';

interface Props {
  payment: VendorPayment;
  onClose: () => void;
  onSaved: (payment: VendorPayment) => void;
}

/**
 * Manual payment review: the admin records the amount actually received (which
 * may differ from the package price) and chooses an explicit expiry date.
 * Reviewed payments open the same dialog in correction mode — the amount and
 * the internal note stay editable, while the decision and the deadline are
 * locked.
 */
export function PaymentReviewModal({ payment, onClose, onSaved }: Props) {
  const reviewed = payment.status !== 'PENDING_REVIEW';
  const [decision, setDecision] = useState<Decision>('VERIFIED');
  const [amount, setAmount] = useState(String(payment.amount));
  const [dueDate, setDueDate] = useState(toDateInput(payment.paymentDueAt) || new Date(Date.now() + 7 * DAY_MS).toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [internalNote, setInternalNote] = useState(payment.adminNote ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) { setError('Enter the amount actually received.'); return; }
    setBusy(true);
    try {
      const options = { amount: parsedAmount, ...(reviewed ? {} : { paymentDueAt: fromDateInput(dueDate) }), adminNote: internalNote.trim() };
      const updated = reviewed || decision === 'ADJUST'
        ? await paymentsApi.adjust(payment.id, options)
        : await paymentsApi.review(payment.id, decision as 'VERIFIED' | 'REJECTED', note.trim() || undefined, options);
      onSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save payment details');
    } finally {
      setBusy(false);
    }
  };

  const active = reviewed ? 'ADJUST' : decision;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="payment-review-title" onClick={onClose}>
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="payment-review-title" className="text-lg font-bold text-white">{reviewed ? 'Correct payment details' : 'Payment details'}</h2>
            <p className="mt-1 text-sm text-slate-400">{payment.vendorName} · {payment.packageName} · {payment.amount.toLocaleString()} {payment.currency}</p>
            {reviewed && <p className="mt-1 text-xs text-emerald-400">Already {payment.status.replaceAll('_', ' ').toLowerCase()} — the decision stays, the figures can be corrected.</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-slate-400 transition hover:text-white"><X size={18} /></button>
        </div>
        {!reviewed && (
          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl border border-slate-800 bg-slate-950 p-1">
            {([
              { value: 'VERIFIED', label: 'Verify paid', icon: CheckCircle2 },
              { value: 'REJECTED', label: 'Reject', icon: AlertTriangle },
              { value: 'ADJUST', label: 'Adjust details', icon: null },
            ] as const).map((option) => {
              const Icon = option.icon;
              return (
                <button key={option.value} type="button" onClick={() => setDecision(option.value)} className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${decision === option.value ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'}`}>
                  {Icon && <Icon size={14} />}{option.label}
                </button>
              );
            })}
          </div>
        )}
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Amount actually received ({payment.currency})</span>
            <input type="number" min={0} step="1" required value={amount} onChange={(event) => setAmount(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
            <span className="mt-1 block text-[11px] text-slate-500">Recorded amount was {payment.amount.toLocaleString()} {payment.currency}.</span>
          </label>
          {reviewed ? (
            <div>
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Payment expiry</span>
              <p className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-300">{formatDate(payment.paymentDueAt) || 'Not set'}</p>
              <span className="mt-1 block text-[11px] text-slate-500">Locked: only payments awaiting review can be extended.</span>
            </div>
          ) : (
            <label>
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Payment expiry</span>
              <input type="date" required value={dueDate} onChange={(event) => setDueDate(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
              <span className="mt-1 block text-[11px] text-slate-500">The countdown on payment records starts from this date.</span>
            </label>
          )}
          {!reviewed && (
            <label className="sm:col-span-2">
              <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Review note (optional)</span>
              <textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Approval note or rejection reason" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
            </label>
          )}
          <label className="sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Internal note (admin only)</span>
            <textarea rows={2} value={internalNote} onChange={(event) => setInternalNote(event.target.value)} placeholder="e.g. paid 3,000 today, 2,000 next week" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
            <span className="mt-1 block text-[11px] text-slate-500">Never shown to the vendor.</span>
          </label>
        </div>
        {error && <p className="mt-4 rounded-lg border border-rose-900 bg-rose-950/40 px-3 py-2 text-sm text-rose-300">{error}</p>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-60">
            {busy ? 'Saving…' : active === 'ADJUST' ? 'Save details' : active === 'VERIFIED' ? 'Verify payment' : 'Reject payment'}
          </button>
        </div>
      </form>
    </div>
  );
}

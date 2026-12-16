import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, ShieldCheck } from 'lucide-react';
import { PaymentReviewModal } from '../components/admin/PaymentReviewModal';
import { useAuth } from '../context/AuthContext';
import { paymentsApi, type VendorPayment } from '../services/payments';

type PaymentFilter = 'ALL' | 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED';

const FILTERS: PaymentFilter[] = ['ALL', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'];
const DAY_MS = 86400000;

const statusTone: Record<string, string> = { PENDING_REVIEW: 'bg-amber-950/50 text-amber-300', VERIFIED: 'bg-emerald-950/50 text-emerald-300', REJECTED: 'bg-rose-950/50 text-rose-300' };
const vendorTone: Record<string, string> = { PENDING_PAYMENT: 'bg-forest-800 text-forest-300', PENDING_APPROVAL: 'bg-sky-950/50 text-sky-300', ACTIVE: 'bg-emerald-950/50 text-emerald-300', SUSPENDED: 'bg-amber-950/50 text-amber-300', DEACTIVATED: 'bg-rose-950/50 text-rose-300' };

function formatDate(value?: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function dueLabel(payment: VendorPayment) {
  if (!payment.paymentDueAt) return '—';
  const remaining = new Date(payment.paymentDueAt).getTime() - Date.now();
  const days = Math.max(1, Math.ceil(Math.abs(remaining) / DAY_MS));
  return remaining >= 0 ? `${days} day${days === 1 ? '' : 's'} left` : `Overdue ${days} day${days === 1 ? '' : 's'}`;
}

export function AdminPaymentsPage() {
  const { user } = useAuth();
  const [payments, setPayments] = useState<VendorPayment[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [reviewing, setReviewing] = useState<{ payment: VendorPayment; decision: 'VERIFIED' | 'REJECTED' | 'ADJUST' } | null>(null);
  const [filter, setFilter] = useState<PaymentFilter>('ALL');

  const load = () => paymentsApi.adminList().then(setPayments).catch((err) => setError(err instanceof Error ? err.message : 'Unable to load payment records'));
  useEffect(() => { if (user?.role !== 'ADMIN') return; void load(); const timer = window.setInterval(() => void load(), 30000); return () => window.clearInterval(timer); }, [user?.role]);

  const stats = useMemo(() => {
    const pending = payments.filter((payment) => payment.status === 'PENDING_REVIEW');
    const verified = payments.filter((payment) => payment.status === 'VERIFIED');
    const rejected = payments.filter((payment) => payment.status === 'REJECTED');
    const overdue = pending.filter((payment) => payment.paymentDueAt && new Date(payment.paymentDueAt).getTime() < Date.now());
    return { pending: pending.length, verified: verified.length, rejected: rejected.length, overdue: overdue.length, verifiedTotal: verified.reduce((sum, payment) => sum + payment.amount, 0), currency: verified[0]?.currency ?? payments[0]?.currency ?? '' };
  }, [payments]);

  const paidByVendor = useMemo(() => {
    const totals = new Map<string, number>();
    for (const payment of payments) {
      if (payment.status !== 'VERIFIED') continue;
      const key = payment.vendorEmail || payment.vendorName || payment.id;
      totals.set(key, (totals.get(key) ?? 0) + payment.amount);
    }
    return totals;
  }, [payments]);

  const visible = filter === 'ALL' ? payments : payments.filter((payment) => payment.status === filter);

  const extend = async (payment: VendorPayment) => {
    setBusyId(payment.id);
    try {
      const updated = await paymentsApi.extend(payment.id, { days: 7 });
      setPayments((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extend the deadline');
    } finally {
      setBusyId('');
    }
  };

  if (!user || user.role !== 'ADMIN') return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Admin access required</h1><Link to="/admin/login" className="mt-4 inline-block font-semibold text-emerald-700">Sign in</Link></div>;

  return (
    <div className="mx-auto max-w-7xl bg-forest-950 px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-800 text-forest-100"><ShieldCheck size={22} /></span>
        <div>
          <h1 className="text-xl font-extrabold text-forest-50">Vendor payments</h1>
          <p className="text-sm text-forest-300">Track what each vendor paid, whether it was received, and how much time remains before the payment window closes.</p>
        </div>
      </div>
      {error && <p className="mt-5 rounded-lg bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Awaiting review" value={stats.pending} detail="Submitted payments" icon={Clock} tone="bg-amber-950/50 text-amber-300" />
        <Stat label="Verified" value={stats.verified} detail={`${stats.verifiedTotal.toLocaleString()} ${stats.currency} received`} icon={ShieldCheck} tone="bg-emerald-950/50 text-emerald-300" />
        <Stat label="Rejected" value={stats.rejected} detail="Returned to vendor" icon={AlertTriangle} tone="bg-rose-950/50 text-rose-300" />
        <Stat label="Overdue" value={stats.overdue} detail="Past the payment deadline" icon={AlertTriangle} tone="bg-rose-950/50 text-rose-300" />
      </div>
      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((option) => {
          const count = option === 'ALL' ? payments.length : payments.filter((payment) => payment.status === option).length;
          return (
            <button key={option} type="button" onClick={() => setFilter(option)} className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${filter === option ? 'border-forest-500 bg-forest-600 text-forest-50' : 'border-forest-700 bg-forest-800 text-forest-300 hover:border-forest-500'}`}>
              {option === 'ALL' ? 'All' : option.toLowerCase().replaceAll('_', ' ')} <span className="ml-1 opacity-70">{count}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-5 overflow-x-auto rounded-2xl border border-forest-800 bg-forest-900">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-forest-800 bg-forest-800 text-xs uppercase tracking-wide text-forest-300">
            <tr><th className="px-4 py-3">Vendor</th><th className="px-4 py-3">Package</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Submitted</th><th className="px-4 py-3">Payment deadline</th><th className="px-4 py-3">Vendor status</th><th className="px-4 py-3">Payment status</th><th className="px-4 py-3">Reviewed</th><th className="px-4 py-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-forest-800">
            {visible.map((payment) => {
              const overdue = payment.status === 'PENDING_REVIEW' && payment.paymentDueAt && new Date(payment.paymentDueAt).getTime() < Date.now();
              const paid = paidByVendor.get(payment.vendorEmail || payment.vendorName || payment.id);
              return (
                <tr key={payment.id}>
                  <td className="px-4 py-4">
                    <div className="font-semibold text-forest-100">{payment.vendorName}</div>
                    <div className="text-xs text-forest-400">{payment.vendorEmail}<br />{payment.businessName}</div>
                    {paid !== undefined && <div className="mt-1 text-[11px] font-semibold text-emerald-400">Paid to date: {paid.toLocaleString()} {payment.currency}</div>}
                    {payment.adminNote && <div className="mt-1 max-w-[260px] text-[11px] italic text-forest-400">“{payment.adminNote}”</div>}
                  </td>
                  <td className="px-4 py-4 text-xs text-forest-300">{payment.packageName}</td>
                  <td className="px-4 py-4 font-semibold text-forest-100">{payment.amount.toLocaleString()} {payment.currency}</td>
                  <td className="px-4 py-4 text-xs font-semibold">
                    {payment.packagePrice === null || payment.packagePrice === undefined ? '—' : (() => { const remaining = payment.packagePrice - payment.amount; return remaining > 0 ? `${remaining.toLocaleString()} ${payment.currency} left` : remaining === 0 ? 'Settled' : `${Math.abs(remaining).toLocaleString()} ${payment.currency} overpaid`; })()}
                  </td>
                  <td className="px-4 py-4 text-xs text-forest-400">{payment.paymentMethod}<br />{payment.reference || 'No reference'}{payment.notes ? <div className="mt-1 text-[11px] text-forest-400">{payment.notes}</div> : null}</td>
                  <td className="px-4 py-4 text-xs text-forest-400">{formatDate(payment.submittedAt)}</td>
                  <td className={`px-4 py-4 text-xs font-semibold ${overdue ? 'text-rose-400' : 'text-forest-300'}`}>
                    {overdue && <AlertTriangle size={12} className="mr-1 inline" />}
                    {dueLabel(payment)}
                  </td>
                  <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${vendorTone[payment.vendorStatus ?? ''] ?? 'bg-forest-800 text-forest-300'}`}>{payment.vendorStatus ?? 'Unknown'}</span></td>
                  <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone[payment.status] ?? 'bg-forest-800 text-forest-300'}`}>{payment.status.replaceAll('_', ' ')}</span></td>
                  <td className="px-4 py-4 text-xs text-forest-400">{payment.reviewerName ? `${payment.reviewerName} · ${formatDate(payment.reviewedAt)}` : '—'}</td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-2">
                      {payment.status === 'PENDING_REVIEW' && <>
                        <button disabled={busyId === payment.id} onClick={() => setReviewing({ payment, decision: 'VERIFIED' })} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Verify paid</button>
                        <button disabled={busyId === payment.id} onClick={() => setReviewing({ payment, decision: 'REJECTED' })} className="rounded-md bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Reject</button>
                        <button disabled={busyId === payment.id} onClick={() => void extend(payment)} className="rounded-md border border-forest-700 px-3 py-1.5 text-xs font-semibold text-forest-200 disabled:opacity-50">+7d</button>
                      </>}
                      <button disabled={busyId === payment.id} onClick={() => setReviewing({ payment, decision: 'ADJUST' })} className="rounded-md border border-forest-700 px-3 py-1.5 text-xs font-semibold text-forest-200 disabled:opacity-50">Adjust</button>
                      {payment.status !== 'PENDING_REVIEW' && <span className="text-xs text-forest-400">Reviewed{payment.reviewNote ? ` · ${payment.reviewNote}` : ''}</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {reviewing && <PaymentReviewModal payment={reviewing.payment} onClose={() => setReviewing(null)} onSaved={(updated) => { setPayments((current) => current.map((item) => (item.id === updated.id ? updated : item))); setReviewing(null); setBusyId(''); }} />}
        {visible.length === 0 && <p className="p-8 text-center text-sm text-forest-400">{payments.length === 0 ? 'No payment records found.' : 'No payments match this filter.'}</p>}
      </div>
    </div>
  );
}

function Stat({ label, value, detail, icon: Icon, tone }: { label: string; value: number | string; detail: string; icon: typeof Clock; tone: string }) {
  return (
    <div className="rounded-2xl border border-forest-800 bg-forest-900 p-5">
      <div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wide text-forest-300">{label}</p><span className={`rounded-lg p-1.5 ${tone}`}><Icon size={15} /></span></div>
      <p className="mt-3 text-2xl font-extrabold text-forest-50">{value}</p>
      <p className="mt-1 text-xs text-forest-400">{detail}</p>
    </div>
  );
}

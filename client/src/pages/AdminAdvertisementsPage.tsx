import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CircleDollarSign, Clock, Image as ImageIcon, Megaphone, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { AdvertisementFormModal } from '../components/admin/AdvertisementFormModal';
import { useAuth } from '../context/AuthContext';
import { advertisementsApi, type Advertisement } from '../services/advertisements';

type AdFilter = 'ALL' | 'SHOWING' | 'EXPIRED' | 'UNPAID';

const FILTERS: { key: AdFilter; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'SHOWING', label: 'Showing on website' },
  { key: 'EXPIRED', label: 'Expired' },
  { key: 'UNPAID', label: 'Not fully paid' },
];
const DAY_MS = 86400000;

const paymentTone: Record<string, string> = {
  PAID: 'bg-emerald-950/50 text-emerald-300',
  PARTIAL: 'bg-amber-950/50 text-amber-300',
  UNPAID: 'bg-rose-950/50 text-rose-300',
};

function formatDate(value?: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(value));
}

function expiryLabel(ad: Advertisement) {
  if (!ad.expiresAt) return 'No expiry';
  const remaining = new Date(ad.expiresAt).getTime() - Date.now();
  const days = Math.max(1, Math.ceil(Math.abs(remaining) / DAY_MS));
  return remaining >= 0 ? `${days} day${days === 1 ? '' : 's'} left` : `Expired ${days} day${days === 1 ? '' : 's'} ago`;
}

function balanceLabel(ad: Advertisement) {
  if (ad.balance > 0) return { text: `${ad.balance.toLocaleString()} ${ad.currency} left`, tone: 'text-amber-300' };
  if (ad.balance === 0) return { text: 'Settled', tone: 'text-emerald-300' };
  return { text: `${Math.abs(ad.balance).toLocaleString()} ${ad.currency} overpaid`, tone: 'text-emerald-300' };
}

const isShowing = (ad: Advertisement) => ad.isActive && !ad.expired;

export function AdminAdvertisementsPage() {
  const { user } = useAuth();
  const [ads, setAds] = useState<Advertisement[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [filter, setFilter] = useState<AdFilter>('ALL');
  const [editing, setEditing] = useState<{ ad: Advertisement | null } | null>(null);

  const load = () =>
    advertisementsApi
      .adminList()
      .then(setAds)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load advertisements'));

  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    void load();
    const timer = window.setInterval(() => void load(), 30000);
    return () => window.clearInterval(timer);
  }, [user?.role]);

  const stats = useMemo(() => {
    const currency = ads[0]?.currency ?? 'RWF';
    return {
      live: ads.filter(isShowing).length,
      total: ads.length,
      received: ads.reduce((sum, ad) => sum + ad.amountPaid, 0),
      outstanding: ads.reduce((sum, ad) => sum + Math.max(0, ad.balance), 0),
      currency,
    };
  }, [ads]);

  const matches = (ad: Advertisement) =>
    filter === 'ALL' ||
    (filter === 'SHOWING' && isShowing(ad)) ||
    (filter === 'EXPIRED' && ad.expired) ||
    (filter === 'UNPAID' && ad.paymentStatus !== 'PAID');
  const visible = ads.filter(matches);

  const upsert = (saved: Advertisement) =>
    setAds((current) =>
      [...current.filter((ad) => ad.id !== saved.id), saved].sort(
        (a, b) => a.sortOrder - b.sortOrder || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    );

  const toggleActive = async (ad: Advertisement) => {
    setBusyId(ad.id);
    setError('');
    try {
      upsert(await advertisementsApi.update(ad.id, { isActive: !ad.isActive }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update advertisement');
    } finally {
      setBusyId('');
    }
  };

  const remove = async (ad: Advertisement) => {
    if (!window.confirm(`Delete the advertisement for "${ad.advertiserName}" (${ad.title})? It will stop showing on the website immediately.`)) return;
    setBusyId(ad.id);
    setError('');
    try {
      await advertisementsApi.remove(ad.id);
      setAds((current) => current.filter((item) => item.id !== ad.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete advertisement');
    } finally {
      setBusyId('');
    }
  };

  if (!user || user.role !== 'ADMIN')
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-forest-50">Admin access required</h1>
        <Link to="/admin/login" className="mt-4 inline-block font-semibold text-emerald-400">
          Sign in
        </Link>
      </div>
    );

  return (
    <div className="mx-auto max-w-7xl bg-forest-950 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-800 text-forest-100">
            <Megaphone size={22} />
          </span>
          <div>
            <h1 className="text-xl font-extrabold text-forest-50">Advertisements</h1>
            <p className="text-sm text-forest-300">Partner banners shown on the homepage slideshow. Track each advertiser&apos;s agreed amount, what they have paid, and when their placement runs out — separately from vendor payments.</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ ad: null })}
          className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          <Plus size={16} /> New advertisement
        </button>
      </div>

      {error && <p className="mt-5 rounded-lg bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Showing now" value={stats.live} detail="Live slides on the homepage" icon={Megaphone} tone="bg-emerald-950/50 text-emerald-300" />
        <Stat label="Advertisements" value={stats.total} detail="All placements, past and present" icon={ImageIcon} tone="bg-forest-800 text-forest-300" />
        <Stat label="Received" value={`${stats.received.toLocaleString()} ${stats.currency}`} detail="Advertisement money received" icon={CircleDollarSign} tone="bg-emerald-950/50 text-emerald-300" />
        <Stat label="Outstanding" value={`${stats.outstanding.toLocaleString()} ${stats.currency}`} detail="Agreed but not yet received" icon={AlertTriangle} tone="bg-amber-950/50 text-amber-300" />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${filter === key ? 'border-forest-500 bg-forest-600 text-forest-50' : 'border-forest-700 bg-forest-800 text-forest-300 hover:border-forest-500'}`}
          >
            {label} <span className="ml-1 opacity-70">{ads.filter((ad) => key === 'ALL' ? true : key === 'SHOWING' ? isShowing(ad) : key === 'EXPIRED' ? ad.expired : ad.paymentStatus !== 'PAID').length}</span>
          </button>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-forest-800 bg-forest-900">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-forest-800 bg-forest-800 text-xs uppercase tracking-wide text-forest-300">
            <tr>
              <th className="px-4 py-3">Advertisement</th>
              <th className="px-4 py-3">Agreed</th>
              <th className="px-4 py-3">Received</th>
              <th className="px-4 py-3">Balance</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Website</th>
              <th className="px-4 py-3">Runs until</th>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-forest-800">
            {visible.map((ad) => {
              const balance = balanceLabel(ad);
              return (
                <tr key={ad.id}>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-3">
                      <img src={ad.imageUrl} alt={ad.title} className="h-14 w-24 shrink-0 rounded-lg border border-forest-800 object-cover" />
                      <div className="min-w-0">
                        <div className="font-semibold text-forest-100">{ad.advertiserName}</div>
                        <div className="text-xs text-forest-400">{ad.title}</div>
                        {ad.linkUrl && <div className="max-w-[220px] truncate text-[11px] text-emerald-400">{ad.linkUrl}</div>}
                        {ad.adminNote && <div className="mt-1 max-w-[260px] text-[11px] italic text-forest-400">“{ad.adminNote}”</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 font-semibold text-forest-100">{ad.amount.toLocaleString()} {ad.currency}</td>
                  <td className="px-4 py-4 text-forest-200">{ad.amountPaid.toLocaleString()} {ad.currency}</td>
                  <td className={`px-4 py-4 text-xs font-semibold ${balance.tone}`}>{balance.text}</td>
                  <td className="px-4 py-4">
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${paymentTone[ad.paymentStatus]}`}>{ad.paymentStatus}</span>
                  </td>
                  <td className="px-4 py-4">
                    {ad.expired ? (
                      <span className="rounded-full bg-rose-950/50 px-2.5 py-1 text-[11px] font-bold text-rose-300">Expired</span>
                    ) : ad.isActive ? (
                      <span className="rounded-full bg-emerald-950/50 px-2.5 py-1 text-[11px] font-bold text-emerald-300">Showing</span>
                    ) : (
                      <span className="rounded-full bg-forest-800 px-2.5 py-1 text-[11px] font-bold text-forest-300">Paused</span>
                    )}
                  </td>
                  <td className="px-4 py-4 text-xs text-forest-300">
                    {formatDate(ad.expiresAt)}
                    <div className={ad.expired ? 'mt-1 font-semibold text-rose-300' : 'mt-1 text-forest-400'}>{expiryLabel(ad)}</div>
                  </td>
                  <td className="px-4 py-4 text-forest-300">{ad.sortOrder}</td>
                  <td className="px-4 py-4">
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" disabled={busyId === ad.id} onClick={() => setEditing({ ad })} className="flex items-center gap-1 rounded-lg border border-forest-700 px-2.5 py-1.5 text-xs font-semibold text-forest-200 transition hover:border-forest-500 disabled:opacity-50">
                        <Pencil size={12} /> Edit
                      </button>
                      <button type="button" disabled={busyId === ad.id} onClick={() => void toggleActive(ad)} className="flex items-center gap-1 rounded-lg border border-forest-700 px-2.5 py-1.5 text-xs font-semibold text-forest-200 transition hover:border-forest-500 disabled:opacity-50">
                        {ad.isActive ? <Pause size={12} /> : <Play size={12} />} {ad.isActive ? 'Pause' : 'Resume'}
                      </button>
                      <button type="button" disabled={busyId === ad.id} onClick={() => void remove(ad)} className="flex items-center gap-1 rounded-lg border border-rose-900 px-2.5 py-1.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-950/40 disabled:opacity-50">
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-sm text-forest-400">
                  No advertisements match this view. <button type="button" onClick={() => setEditing({ ad: null })} className="font-semibold text-emerald-400 hover:underline">Add the first one</button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-forest-400">
        <Clock size={13} /> Slides rotate every 6 seconds on the homepage, above the vendor products. Paused or expired advertisements stop showing immediately.
      </p>

      {editing && (
        <AdvertisementFormModal
          initial={editing.ad}
          onClose={() => setEditing(null)}
          onSaved={(saved) => {
            upsert(saved);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, detail, icon: Icon, tone }: { label: string; value: number | string; detail: string; icon: typeof Clock; tone: string }) {
  return (
    <div className="rounded-2xl border border-forest-800 bg-forest-900 p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-forest-300">{label}</p>
        <span className={`rounded-lg p-1.5 ${tone}`}>
          <Icon size={15} />
        </span>
      </div>
      <p className="mt-3 text-2xl font-extrabold text-forest-50">{value}</p>
      <p className="mt-1 text-xs text-forest-400">{detail}</p>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { advertisementsApi, type Advertisement, type AdvertisementInput } from '../../services/advertisements';

const DAY_MS = 86400000;

/** Bare domains ("partner-shop.com") become https links; internal paths stay as-is. */
function normalizeLink(value: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('/') || trimmed.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    return trimmed || null;
  }
  return `https://${trimmed}`;
}

function toDateInput(value?: string | null) {
  if (!value) return '';
  return new Date(value).toISOString().slice(0, 10);
}

function parseWhole(value: string) {
  if (value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : NaN;
}

const inputClass =
  'mt-1.5 w-full rounded-lg border border-forest-700 bg-forest-950 px-3 py-2.5 text-sm text-forest-50 placeholder:text-forest-500 focus:border-forest-500 focus:outline-none';

/**
 * Create/edit form for one advertisement placement. Pricing is tracked
 * separately from vendor payments: `amount` is the agreed price and
 * `amountPaid` is what has actually been received — both stay editable
 * so part-payments and corrections are recorded, like vendor payments.
 * The expiry date is likewise editable on every record.
 */
export function AdvertisementFormModal({
  initial,
  onClose,
  onSaved,
}: {
  initial: Advertisement | null;
  onClose: () => void;
  onSaved: (advertisement: Advertisement) => void;
}) {
  const [advertiserName, setAdvertiserName] = useState(initial?.advertiserName ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '');
  const [linkUrl, setLinkUrl] = useState(initial?.linkUrl ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [amountPaid, setAmountPaid] = useState(initial ? String(initial.amountPaid) : '');
  const [expiresDate, setExpiresDate] = useState(
    initial ? toDateInput(initial.expiresAt) : new Date(Date.now() + 30 * DAY_MS).toISOString().slice(0, 10),
  );
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [sortOrder, setSortOrder] = useState(initial ? String(initial.sortOrder) : '');
  const [adminNote, setAdminNote] = useState(initial?.adminNote ?? '');
  const [error, setError] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const parsedAmount = parseWhole(amount);
  const parsedPaid = parseWhole(amountPaid);
  const balanceHint =
    parsedAmount !== null && !Number.isNaN(parsedAmount) && parsedPaid !== null && !Number.isNaN(parsedPaid)
      ? parsedPaid > parsedAmount
        ? `${(parsedPaid - parsedAmount).toLocaleString()} overpaid`
        : parsedPaid === parsedAmount
          ? 'Settled in full'
          : `${(parsedAmount - parsedPaid).toLocaleString()} still outstanding`
      : null;

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    setUploadError('');
    try {
      setImageUrl(await advertisementsApi.uploadToCloudinary(file));
    } catch (err) {
      setUploadError(`${err instanceof Error ? err.message : 'Image upload failed'} — or paste an image URL below instead.`);
    } finally {
      setUploading(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (advertiserName.trim().length < 2) return setError('Advertiser name is required.');
    if (title.trim().length < 2) return setError('Title is required.');
    if (!imageUrl.trim()) return setError('Add a picture — upload one or paste an image URL.');
    if (parsedAmount === null || Number.isNaN(parsedAmount)) return setError('Enter the agreed amount as a whole number (0 or more).');
    if (parsedPaid !== null && Number.isNaN(parsedPaid)) return setError('Enter the amount received as a whole number (0 or more).');
    const parsedOrder = parseWhole(sortOrder);
    if (parsedOrder !== null && Number.isNaN(parsedOrder)) return setError('Slide order must be a whole number (0 or more).');

    const input: AdvertisementInput = {
      advertiserName: advertiserName.trim(),
      title: title.trim(),
      imageUrl: imageUrl.trim(),
      linkUrl: normalizeLink(linkUrl),
      amount: parsedAmount,
      amountPaid: parsedPaid ?? 0,
      expiresAt: expiresDate ? new Date(`${expiresDate}T23:59:59.000Z`).toISOString() : null,
      isActive,
      adminNote: adminNote.trim() || null,
      ...(parsedOrder !== null ? { sortOrder: parsedOrder } : {}),
    };

    setBusy(true);
    try {
      const saved = initial ? await advertisementsApi.update(initial.id, input) : await advertisementsApi.create(input);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save advertisement');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70">
      <div className="flex min-h-full items-center justify-center p-4">
      <form onSubmit={save} className="w-full max-w-2xl rounded-2xl border border-forest-800 bg-forest-900 p-6 text-forest-100 shadow-2xl">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-forest-50">{initial ? 'Edit advertisement' : 'New advertisement'}</h2>
            <p className="mt-1 text-sm text-forest-400">The picture goes live on the homepage slideshow as soon as it is showing and not expired.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-forest-300 transition hover:bg-forest-800 hover:text-forest-50">
            <X size={18} />
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-forest-200">
            Advertiser / partner *
            <input value={advertiserName} onChange={(event) => setAdvertiserName(event.target.value)} placeholder="e.g. MTN Rwanda" className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-forest-200">
            Title *
            <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Weekend sale banner" className={inputClass} />
          </label>
        </div>

        <div className="mt-4">
          <span className="text-sm font-medium text-forest-200">Picture *</span>
          <input type="file" accept="image/*" onChange={onFile} disabled={uploading} className="mt-1.5 block w-full text-sm text-forest-300 file:mr-3 file:rounded-lg file:border-0 file:bg-forest-700 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-forest-50 hover:file:bg-forest-600" />
          <p className="mt-1 text-xs text-forest-400">{uploading ? 'Uploading…' : 'Upload a banner picture, or paste its URL below.'}</p>
          {uploadError && <p className="mt-1.5 text-xs font-semibold text-rose-300">{uploadError}</p>}
          <input value={imageUrl} onChange={(event) => { setImageUrl(event.target.value); setUploadError(''); }} placeholder="https://… image URL" className={inputClass} />
          {imageUrl.trim() && <img src={imageUrl} alt="" className="mt-3 max-h-72 w-full rounded-xl border border-forest-800 bg-forest-950 object-contain" />}
        </div>

        <label className="mt-4 block text-sm font-medium text-forest-200">
          Advertiser website link (optional)
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="e.g. partner-shop.com — or /shop for a page on this site" className={inputClass} />
          <span className="mt-1 block text-xs font-normal text-forest-400">Visitors who click this picture will be taken to this link. Leave empty if the advertiser has no website — the picture will still show.</span>
        </label>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-forest-200">
            Agreed amount (RWF) *
            <input type="number" min={0} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="50000" className={inputClass} />
          </label>
          <label className="block text-sm font-medium text-forest-200">
            Amount received (RWF)
            <input type="number" min={0} step={1} value={amountPaid} onChange={(event) => setAmountPaid(event.target.value)} placeholder="0" className={inputClass} />
          </label>
        </div>
        {balanceHint && <p className="mt-2 text-xs font-semibold text-forest-300">{balanceHint}</p>}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-forest-200">
            Runs until (expiry date)
            <input type="date" value={expiresDate} onChange={(event) => setExpiresDate(event.target.value)} className={inputClass} />
            <span className="mt-1 block text-xs font-normal text-forest-400">Leave empty for no end date. After this day the slide stops showing.</span>
          </label>
          <label className="block text-sm font-medium text-forest-200">
            Slide order
            <input type="number" min={0} step={1} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} placeholder="Auto (shows last)" className={inputClass} />
            <span className="mt-1 block text-xs font-normal text-forest-400">Lower numbers slide first.</span>
          </label>
        </div>

        <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-sm text-forest-200">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} className="h-4 w-4 rounded accent-emerald-500" />
          Show on website
        </label>

        <label className="mt-4 block text-sm font-medium text-forest-200">
          Internal note (admins only — never shown on the website)
          <textarea value={adminNote} onChange={(event) => setAdminNote(event.target.value)} rows={2} placeholder="e.g. Paid via bank transfer; balance due Friday" className={inputClass} />
        </label>

        {error && <p className="mt-5 rounded-lg bg-rose-950/40 p-3 text-sm text-rose-200">{error}</p>}

        <div className="mt-6 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-forest-700 px-4 py-2.5 text-sm font-semibold text-forest-200 transition hover:border-forest-500">
            Cancel
          </button>
          <button type="submit" disabled={busy || uploading} className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50">
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Add advertisement'}
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

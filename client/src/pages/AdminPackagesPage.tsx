import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Boxes, Pencil } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { packagesApi, type PackageRecord } from '../services/packages';

export function AdminPackagesPage() {
  const { user } = useAuth(); const [packages, setPackages] = useState<PackageRecord[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [name, setName] = useState(''); const [price, setPrice] = useState(''); const [limit, setLimit] = useState(''); const [days, setDays] = useState('30'); const [priceEdit, setPriceEdit] = useState<{ id: string; value: string } | null>(null); const [limitEdit, setLimitEdit] = useState<{ id: string; value: string } | null>(null);
  const load = () => packagesApi.list().then(setPackages).catch((err) => setError(err instanceof Error ? err.message : 'Unable to load packages'));
  useEffect(() => { if (user?.role === 'ADMIN') void load(); }, [user?.role]);
  const create = async (event: FormEvent) => { event.preventDefault(); setBusy(true); setError(''); try { const created = await packagesApi.create({ name, description: null, price: Number(price), currency: 'RWF', productLimit: Number(limit), durationDays: Number(days), isActive: true }); setPackages((current) => [...current, created]); setName(''); setPrice(''); setLimit(''); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to create package'); } finally { setBusy(false); } };
  const savePrice = async (pkg: PackageRecord) => {
    const value = Number(priceEdit?.value);
    if (!Number.isFinite(value) || value < 0) { setError('Enter a valid price'); return; }
    try { const updated = await packagesApi.update(pkg.id, { price: value }); setPackages((current) => current.map((item) => (item.id === updated.id ? updated : item))); setPriceEdit(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update price'); }
  };
  const saveLimit = async (pkg: PackageRecord) => {
    const value = Number(limitEdit?.value);
    if (!Number.isInteger(value) || value < 1) { setError('Enter a valid product limit (at least 1)'); return; }
    try { const updated = await packagesApi.update(pkg.id, { productLimit: value }); setPackages((current) => current.map((item) => (item.id === updated.id ? updated : item))); setLimitEdit(null); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to update product limit'); }
  };
  const toggle = async (pkg: PackageRecord) => { try { const updated = await packagesApi.update(pkg.id, { isActive: !pkg.isActive }); setPackages((current) => current.map((item) => item.id === updated.id ? updated : item)); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to update package'); } };
  if (!user || user.role !== 'ADMIN') return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Admin access required</h1><Link to="/admin/login" className="mt-4 inline-block font-semibold text-emerald-400">Sign in</Link></div>;
  return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6"><div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-800 text-forest-100"><Boxes size={22} /></span><div><h1 className="text-xl font-extrabold text-forest-50">Package management</h1><p className="text-sm text-forest-400">Price and product-limit changes apply right away — a new limit updates every vendor account on this package automatically, without touching their products.</p></div></div>{error && <p className="mt-5 rounded-lg bg-rose-950/40 p-3 text-sm text-rose-300">{error}</p>}<form onSubmit={create} className="mt-6 grid gap-3 rounded-2xl border border-forest-800 bg-forest-900 p-6  sm:grid-cols-5"><input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="Package name" className="rounded-lg border border-forest-700 px-3 py-2 text-sm" /><input required type="number" min="0" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price RWF" className="rounded-lg border border-forest-700 px-3 py-2 text-sm" /><input required type="number" min="1" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder="Product limit" className="rounded-lg border border-forest-700 px-3 py-2 text-sm" /><input required type="number" min="1" value={days} onChange={(e) => setDays(e.target.value)} placeholder="Duration days" className="rounded-lg border border-forest-700 px-3 py-2 text-sm" /><button disabled={busy} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Adding…' : 'Add package'}</button></form><div className="mt-6 overflow-x-auto rounded-2xl border border-forest-800 bg-forest-900 "><table className="min-w-full text-left text-sm"><thead className="border-b border-forest-800 bg-forest-800 text-xs uppercase tracking-wide text-forest-400"><tr><th className="px-4 py-3">Package</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Published products</th><th className="px-4 py-3">Duration</th><th className="px-4 py-3">State</th><th className="px-4 py-3">Action</th></tr></thead><tbody className="divide-y divide-forest-800">{packages.map((pkg) => <tr key={pkg.id}><td className="px-4 py-4 font-semibold">{pkg.name}</td><td className="px-4 py-4">
  {priceEdit?.id === pkg.id ? (
    <div className="flex items-center gap-2">
      <input type="number" min={0} value={priceEdit.value} onChange={(event) => setPriceEdit({ id: pkg.id, value: event.target.value })} className="w-24 rounded-md border border-forest-700 px-2 py-1 text-sm" />
      <button onClick={() => void savePrice(pkg)} className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">Save</button>
      <button onClick={() => setPriceEdit(null)} className="rounded-md border border-forest-700 px-2 py-1 text-xs text-forest-400">Cancel</button>
    </div>
  ) : (
    <div className="flex items-center gap-2">
      <span className="font-semibold text-forest-100">{pkg.price.toLocaleString()} {pkg.currency}</span>
      <button onClick={() => setPriceEdit({ id: pkg.id, value: String(pkg.price) })} className="flex items-center gap-1 text-xs font-semibold text-emerald-400"><Pencil size={12} />Change</button>
    </div>
  )}
</td><td className="px-4 py-4">
  {limitEdit?.id === pkg.id ? (
    <div className="flex items-center gap-2">
      <input type="number" min={1} value={limitEdit.value} onChange={(event) => setLimitEdit({ id: pkg.id, value: event.target.value })} className="w-24 rounded-md border border-forest-700 px-2 py-1 text-sm" />
      <button onClick={() => void saveLimit(pkg)} className="rounded-md bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">Save</button>
      <button onClick={() => setLimitEdit(null)} className="rounded-md border border-forest-700 px-2 py-1 text-xs text-forest-400">Cancel</button>
    </div>
  ) : (
    <div className="flex items-center gap-2">
      <span className="font-semibold text-forest-100">{pkg.productLimit}</span>
      <button onClick={() => setLimitEdit({ id: pkg.id, value: String(pkg.productLimit) })} className="flex items-center gap-1 text-xs font-semibold text-emerald-400"><Pencil size={12} />Change</button>
    </div>
  )}
</td><td className="px-4 py-4">{pkg.durationDays} days</td><td className="px-4 py-4">{pkg.isActive ? 'Active' : 'Inactive'}</td><td className="px-4 py-4"><button onClick={() => void toggle(pkg)} className="rounded-md bg-forest-700 px-3 py-2 text-xs font-semibold text-forest-50">{pkg.isActive ? 'Deactivate' : 'Activate'}</button></td></tr>)}</tbody></table></div></div>;
}

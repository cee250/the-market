import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { vendorsApi, type ManagedVendor } from '../services/vendors';
import { packagesApi, type PackageRecord } from '../services/packages';

type VendorAction = 'ACTIVATE' | 'SUSPEND' | 'DEACTIVATE' | 'REACTIVATE';

const actionsFor = (status: string): VendorAction[] => status === 'PENDING_PAYMENT' || status === 'PENDING_APPROVAL' ? ['ACTIVATE', 'DEACTIVATE'] : status === 'ACTIVE' || status === 'EXPIRING_SOON' || status === 'EXPIRED' ? ['SUSPEND', 'DEACTIVATE'] : status === 'SUSPENDED' || status === 'DEACTIVATED' ? ['REACTIVATE'] : ['DEACTIVATE'];
const formatDate = (value: string | null) => value ? new Date(value).toLocaleDateString() : 'Not activated';

export function AdminVendorsPage() {
  const { user } = useAuth();
  const [vendors, setVendors] = useState<ManagedVendor[]>([]);
  const [packages, setPackages] = useState<PackageRecord[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState('');
  const [chosenPackage, setChosenPackage] = useState<Record<string, string>>({});
  const [shiftFor, setShiftFor] = useState<string | null>(null);
  const [shiftPackage, setShiftPackage] = useState<Record<string, string>>({});

  const load = () => {
    vendorsApi.list().then(setVendors).catch((err) => setError(err instanceof Error ? err.message : 'Unable to load vendors'));
    packagesApi.list().then((items) => setPackages(items.filter((pkg) => pkg.isActive))).catch(() => undefined);
  };
  useEffect(() => { if (user?.role !== 'ADMIN') return; void load(); const timer = window.setInterval(() => void load(), 30000); return () => window.clearInterval(timer); }, [user?.role]);

  const packageFor = (vendor: ManagedVendor) => chosenPackage[vendor.id] || vendor.currentPackageId || '';

  const act = async (vendor: ManagedVendor, action: VendorAction) => {
    setError(''); setNotice('');
    let packageId: string | undefined;
    if (action === 'ACTIVATE' || action === 'REACTIVATE') {
      packageId = packageFor(vendor) || undefined;
      if (!packageId && packages.length > 0) { setError(`Choose the package ${vendor.businessName} paid for before activating.`); return; }
    }
    const note = window.prompt(`${action} ${vendor.businessName}. Optional note:`) ?? '';
    setBusyId(vendor.id);
    try {
      const updated = await vendorsApi.action(vendor.id, action, note, packageId);
      setVendors((current) => current.map((item) => item.id === updated.id ? updated : item));
      if (updated.currentPackageName) setNotice(`${vendor.businessName} is now on the ${updated.currentPackageName} package (limit ${updated.currentProductLimit ?? '—'} products).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update vendor');
    } finally {
      setBusyId('');
    }
  };

  const applyShift = async (vendor: ManagedVendor) => {
    const packageId = shiftPackage[vendor.id] || packages.find((pkg) => pkg.id !== vendor.currentPackageId)?.id || '';
    const pkg = packages.find((item) => item.id === packageId);
    if (!pkg) { setError('Choose the new package first.'); return; }
    if (!window.confirm(`Move ${vendor.businessName} to the ${pkg.name} package (max ${pkg.productLimit} products)? Their products stay on the website — only the package limit changes. If they are over the new limit, they simply cannot publish more until they are back under it.`)) return;
    setBusyId(vendor.id); setError(''); setNotice('');
    try {
      const result = await vendorsApi.changePackage(vendor.id, pkg.id);
      setShiftFor(null);
      setNotice(result.overLimit
        ? `${vendor.businessName} moved to ${result.packageName}, but they have ${result.publishedProducts} live products against a limit of ${result.productLimit}. Nothing was deleted; they cannot publish more until they are back under the limit.`
        : `${vendor.businessName} moved to the ${result.packageName} package (limit ${result.productLimit} products). Their products were not touched.`);
      void load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change package');
    } finally {
      setBusyId('');
    }
  };

  if (!user || user.role !== 'ADMIN') return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Admin access required</h1><Link to="/admin/login" className="mt-4 inline-block font-semibold text-emerald-400">Sign in</Link></div>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-forest-800 text-forest-100"><Shield size={22} /></span>
        <div>
          <h1 className="text-xl font-extrabold text-forest-50">Vendor management</h1>
          <p className="text-sm text-forest-400">Choose the package a vendor paid for before activating them. Package limits apply automatically and every action is audited.</p>
        </div>
      </div>
      {error && <p className="mt-5 rounded-lg bg-rose-950/40 p-3 text-sm text-rose-300">{error}</p>}
      {notice && <p className="mt-5 rounded-lg bg-emerald-950/40 p-3 text-sm text-emerald-300">{notice}</p>}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-forest-800 bg-forest-900">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-forest-800 bg-forest-800 text-xs uppercase tracking-wide text-forest-400">
            <tr>
              <th className="px-4 py-3">Vendor</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Package</th>
              <th className="px-4 py-3">Subscription</th>
              <th className="px-4 py-3">Latest payment</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-forest-800">
            {vendors.map((vendor) => {
              const actions = actionsFor(vendor.status);
              const needsPackageChoice = actions.includes('ACTIVATE') || actions.includes('REACTIVATE');
              const overLimit = vendor.currentProductLimit !== null && vendor.publishedProducts > vendor.currentProductLimit;
              return (
                <tr key={vendor.id}>
                  <td className="px-4 py-4">
                    <div className="font-semibold text-forest-100">{vendor.businessName}</div>
                    <div className="text-xs text-forest-400">{vendor.name}</div>
                  </td>
                  <td className="px-4 py-4 text-xs text-forest-300">{vendor.email}<br />{vendor.phone}<br />{vendor.location}</td>
                  <td className="px-4 py-4">
                    <span className="font-semibold">{vendor.status}</span>
                    <div className="text-xs text-forest-400">Email {vendor.emailVerified ? 'verified' : 'unverified'}</div>
                  </td>
                  <td className="px-4 py-4 text-xs">
                    <div className="font-semibold text-forest-100">{vendor.currentPackageName ?? 'No package yet'}</div>
                    <div className="mt-1 text-forest-300">{vendor.publishedProducts} live · {vendor.totalProducts} total{vendor.currentProductLimit !== null ? ` · limit ${vendor.currentProductLimit}` : ''}</div>
                    {overLimit && <div className="mt-1 font-semibold text-amber-300">Over the package limit — new publishing is blocked until they are back under it. No products were removed.</div>}
                  </td>
                  <td className="px-4 py-4 text-xs">
                    <div>Activated: {formatDate(vendor.subscriptionStartDate)}</div>
                    <div className="mt-1 font-semibold text-forest-200">Expires: {formatDate(vendor.subscriptionEndDate)}</div>
                  </td>
                  <td className="px-4 py-4 text-xs">{vendor.latestPayment ? `${vendor.latestPayment.amount.toLocaleString()} ${vendor.latestPayment.currency} · ${vendor.latestPayment.status}` : 'None'}</td>
                  <td className="px-4 py-4">
                    <div className="flex flex-col gap-2">
                      {needsPackageChoice && packages.length > 0 && (
                        <label className="text-[11px] font-semibold uppercase tracking-wide text-forest-400">
                          Package paid for
                          <select
                            value={packageFor(vendor)}
                            onChange={(event) => setChosenPackage((current) => ({ ...current, [vendor.id]: event.target.value }))}
                            className="mt-1 w-full rounded-md border border-forest-700 bg-forest-800 px-2 py-1.5 text-xs font-normal text-forest-100"
                          >
                            <option value="">Choose package…</option>
                            {packages.map((pkg) => <option key={pkg.id} value={pkg.id}>{pkg.name} — max {pkg.productLimit} products · {pkg.price.toLocaleString()} {pkg.currency}</option>)}
                          </select>
                        </label>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {actions.map((action) => (
                          <button key={action} disabled={busyId === vendor.id} onClick={() => void act(vendor, action)} className="rounded-md bg-forest-700 px-3 py-2 text-xs font-semibold text-forest-50 disabled:opacity-50">{action}</button>
                        ))}
                        {vendor.currentPackageId && (
                          <button disabled={busyId === vendor.id} onClick={() => setShiftFor(shiftFor === vendor.id ? null : vendor.id)} className="rounded-md border border-forest-600 px-3 py-2 text-xs font-semibold text-emerald-300 disabled:opacity-50">Change package</button>
                        )}
                      </div>
                      {shiftFor === vendor.id && (
                        <div className="rounded-lg border border-forest-700 bg-forest-800 p-3">
                          <label className="text-[11px] font-semibold uppercase tracking-wide text-forest-400">
                            Move to package
                            <select
                              value={shiftPackage[vendor.id] ?? ''}
                              onChange={(event) => setShiftPackage((current) => ({ ...current, [vendor.id]: event.target.value }))}
                              className="mt-1 w-full rounded-md border border-forest-700 bg-forest-900 px-2 py-1.5 text-xs font-normal text-forest-100"
                            >
                              <option value="">Choose package…</option>
                              {packages.filter((pkg) => pkg.id !== vendor.currentPackageId).map((pkg) => <option key={pkg.id} value={pkg.id}>{pkg.name} — max {pkg.productLimit} products</option>)}
                            </select>
                          </label>
                          <p className="mt-2 text-[11px] text-forest-400">Their products stay on the website. Only the package limit changes.</p>
                          <div className="mt-2 flex gap-2">
                            <button disabled={busyId === vendor.id} onClick={() => void applyShift(vendor)} className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">Move package</button>
                            <button onClick={() => setShiftFor(null)} className="rounded-md border border-forest-600 px-3 py-1.5 text-xs font-semibold text-forest-300">Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {vendors.length === 0 && <p className="p-8 text-center text-sm text-forest-400">No vendors found.</p>}
      </div>
    </div>
  );
}

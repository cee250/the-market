import { Link } from 'react-router-dom';
import { Store } from 'lucide-react';
import { AuthShell } from '../components/auth/AuthShell';
import { SignInForm } from '../components/auth/SignInForm';

/** Vendor sign-in at /vendor/login: only accounts with the VENDOR role may complete this form. */
export function VendorLoginPage() {
  return <AuthShell title="Vendor sign in" subtitle="Sign in to manage your shop, products, orders and fulfillment." icon={<Store size={22} />}>
    <SignInForm expectedRole="VENDOR" />
    <div className="mt-5 flex flex-wrap justify-between gap-3 text-sm">
      <Link to="/login" className="font-semibold text-emerald-700 hover:underline">Customer sign-in</Link>
      <Link to="/register/vendor" className="font-semibold text-emerald-700 hover:underline">Register as a vendor</Link>
    </div>
  </AuthShell>;
}

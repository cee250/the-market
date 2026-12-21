import { Link } from 'react-router-dom';
import { ShoppingBag } from 'lucide-react';
import { SITE } from '../../config/site';

/**
 * Minimal footer: the storefront displays vendor products only, so the
 * footer carries no shop/category/newsletter content — just the brand
 * link back to the product listing and the copyright line.
 */
export function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 sm:flex-row sm:px-6">
        <Link to="/" className="flex items-center gap-2" aria-label="Market home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500 text-white">
            <ShoppingBag size={19} />
          </span>
          <span className="text-xl font-extrabold tracking-tight text-white">{SITE.name}</span>
        </Link>
        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} {SITE.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

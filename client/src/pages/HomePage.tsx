import { useEffect, useState } from 'react';
import { SearchX } from 'lucide-react';
import { AdCarousel } from '../components/ads/AdCarousel';
import { ProductCard } from '../components/product/ProductCard';
import { EmptyState } from '../components/ui/EmptyState';
import { ProductGridSkeleton } from '../components/ui/Skeletons';
import { useAsync } from '../hooks/useAsync';
import { advertisementsApi } from '../services/advertisements';
import { api } from '../services/api';

const PAGE_SIZE = 12;

/**
 * Storefront home: advertiser slides (when any are live) above the
 * vendor product grid.
 *
 * The catalog API only returns PUBLISHED products from ACTIVE vendors,
 * so every card below is a real vendor product — no hero, promo,
 * category or other editorial content is rendered here. Advertisements
 * are fetched separately and render nothing while none are live, so
 * they never displace the products.
 */
export function HomePage() {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const products = useAsync(() => api.getProducts({}), []);
  const ads = useAsync(() => advertisementsApi.publicList(), []);

  const items = products.data ?? [];
  const shown = items.slice(0, visible);
  const hasMore = items.length > visible;

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [products.data]);

  return (
    <>
      <AdCarousel ads={ads.data ?? []} />
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Products</h1>
        {!products.loading && !products.error && (
          <span className="text-sm text-slate-500">
            {items.length} product{items.length === 1 ? '' : 's'}
          </span>
        )}
      </div>

      <div className="mt-6">
        {products.loading ? (
          <ProductGridSkeleton count={8} />
        ) : products.error ? (
          <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
            <p className="text-sm text-slate-500">Products could not be loaded.</p>
            <button
              type="button"
              onClick={() => products.reload()}
              className="mt-4 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No products yet"
            text="Products from vendors will appear here once vendors publish them."
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
              {shown.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
            {hasMore && (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  className="rounded-lg border border-slate-300 bg-white px-8 py-3 text-sm font-semibold text-slate-800 transition hover:border-emerald-600 hover:text-emerald-700"
                >
                  Load more ({items.length - visible} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
    </>
  );
}

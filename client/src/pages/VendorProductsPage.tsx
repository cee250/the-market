import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ImageIcon, PackagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { productsApi, type Category, type Product } from '../services/products';
import { packagesApi, type Entitlement } from '../services/packages';
import { ProductEditModal } from '../components/vendor/ProductEditModal';

const MAX_IMAGES = 8;
const MAX_BYTES = 10 * 1024 * 1024;

function pickFiles(files: FileList | null): File[] {
  return Array.from(files ?? []).filter((file) => file.type.startsWith('image/') && file.size <= MAX_BYTES).slice(0, MAX_IMAGES);
}

async function upload(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) urls.push(await productsApi.uploadToCloudinary(file));
  return urls;
}

export function VendorProductsPage() {
  const { user } = useAuth();
  const createInput = useRef<HTMLInputElement>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [entitlement, setEntitlement] = useState<Entitlement | null>(null);

  const load = () => Promise.all([productsApi.mine(), productsApi.categories(), packagesApi.entitlement().catch(() => null)]).then(([items, nextCategories, nextEntitlement]) => { setProducts(items); setCategories(nextCategories); setEntitlement(nextEntitlement); }).catch((err) => setError(err instanceof Error ? err.message : 'Unable to load products'));
  useEffect(() => { if (user?.role === 'VENDOR') void load(); }, [user?.role]);

  const selectedCategory = categories.find((category) => category.id === categoryId);
  const totalProducts = products.length;
  const publishedProducts = products.filter((product) => product.status === 'PUBLISHED').length;
  const productLimit = entitlement?.productLimit ?? null;
  const remainingProducts = productLimit !== null ? Math.max(0, productLimit - totalProducts) : null;
  const atProductLimit = productLimit !== null && totalProducts >= productLimit;
  const overPublishedLimit = productLimit !== null && publishedProducts > productLimit;
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    setPendingFiles((current) => [...current, ...pickFiles(event.target.files)]);
    event.target.value = '';
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const urls = pendingFiles.length ? await upload(pendingFiles) : [];
      const item = await productsApi.create({ name: name.trim(), price: Number(price), location: location.trim(), categoryId: categoryId || undefined, subcategoryId: subcategoryId || undefined, description: description.trim() || undefined, imageUrls: urls });
      setProducts((current) => [item, ...current]);
      setName(''); setPrice(''); setLocation(''); setDescription(''); setCategoryId(''); setSubcategoryId(''); setPendingFiles([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product');
    } finally {
      setBusy(false);
    }
  };

  const publish = async (product: Product) => {
    try {
      const updated = await productsApi.publish(product.id, product.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED');
      setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change product status');
    }
  };
  const remove = async (product: Product) => {
    if (!window.confirm(`Delete ${product.name}? This also removes it from the storefront.`)) return;
    try {
      await productsApi.remove(product.id);
      setProducts((current) => current.filter((item) => item.id !== product.id));
      if (editing?.id === product.id) setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete product');
    }
  };
  const addVariant = async (product: Product) => {
    const variantSku = window.prompt('Variant SKU');
    if (!variantSku) return;
    const stock = Number(window.prompt('Variant stock', '0') ?? '0');
    try {
      await productsApi.addVariant(product.id, { sku: variantSku, stock, color: window.prompt('Color (optional)') || undefined, size: window.prompt('Size (optional)') || undefined });
      const updated = await productsApi.mine();
      setProducts(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add variant');
    }
  };

  if (!user || user.role !== 'VENDOR') return <div className="mx-auto max-w-xl px-4 py-16 text-center"><h1 className="text-xl font-bold">Vendor access required</h1><Link to="/vendor/login" className="mt-4 inline-block font-semibold text-emerald-700">Sign in</Link></div>;

  return (
    <div className="vendor-workspace min-h-screen bg-[#0b1220] text-slate-100 mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-600 text-white"><PackagePlus size={22} /></span>
        <div>
          <h1 className="text-xl font-extrabold">Products</h1>
          <p className="text-sm text-slate-500">Draft first, then publish. Up to {MAX_IMAGES} photos per product; edits update the storefront instantly.</p>
        </div>
      </div>
      {error && <p className="mt-5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {entitlement && productLimit !== null && (
        <div className={`mt-5 rounded-lg p-3 text-sm ${overPublishedLimit || atProductLimit ? 'bg-amber-50 text-amber-800' : 'bg-emerald-50 text-emerald-800'}`}>
          <p><span className="font-semibold">{entitlement.packageName} package:</span> {totalProducts} of {productLimit} products used{remainingProducts !== null ? ` · ${remainingProducts} remaining` : ''} ({publishedProducts} live on the storefront).</p>
          {overPublishedLimit && <p className="mt-1">Your live products exceed your current package limit. They stay on the website, but you cannot publish more until you are back under the limit — unpublish or delete some products, or contact Market to upgrade your package.</p>}
          {atProductLimit && !overPublishedLimit && <p className="mt-1">You have reached your package maximum. Delete a product to add another, or contact Market to upgrade your package.</p>}
        </div>
      )}
      <form onSubmit={create} className="mt-6 rounded-2xl bg-white p-6 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Product name</span>
            <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} placeholder="Product name" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Price (RWF)</span>
            <input required type="number" min={0} value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Price" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="sm:col-span-3">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Location</span>
            <input required minLength={2} value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="sm:col-span-3">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Description (optional)</span>
            <textarea rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Short description shown on the product page" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Category</span>
            <select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setSubcategoryId(''); }} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm">
              <option value="">Choose category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-400">Subcategory</span>
            <select value={subcategoryId} disabled={!selectedCategory} onChange={(event) => setSubcategoryId(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:opacity-50">
              <option value="">Choose subcategory</option>
              {selectedCategory?.subcategories.map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}</option>)}
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
          <button type="button" disabled={pendingFiles.length >= MAX_IMAGES} onClick={() => createInput.current?.click()} className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
            <Plus size={14} />Add photos
          </button>
          <input ref={createInput} type="file" accept="image/*" multiple className="hidden" onChange={pick} />
          <span className="text-xs text-slate-500">{pendingFiles.length === 0 ? `No photos selected — you can add them after saving, or attach up to ${MAX_IMAGES} now.` : `${pendingFiles.length} of ${MAX_IMAGES} selected · photos are uploaded to Cloudinary before the product is created.`}</span>
          {pendingFiles.length > 0 && (
            <button type="button" onClick={() => setPendingFiles([])} className="ml-auto flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-700"><Trash2 size={12} />Clear</button>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button disabled={busy || atProductLimit} className="rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Saving…' : 'Add draft product'}</button>
          <span className="self-center text-xs text-slate-400">{atProductLimit ? 'Package maximum reached — delete a product or upgrade your package to add more.' : 'Saving as a draft keeps it off the storefront until you publish.'}</span>
        </div>
      </form>
      <div className="mt-6 overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">Media</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Actions</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {products.map((product) => (
              <tr key={product.id}>
                <td className="px-4 py-4">
                  <div className="flex items-center gap-3">
                    {product.images[0] ? <img src={product.images[0].url} alt="" className="h-11 w-11 rounded-lg border border-slate-100 object-cover" /> : <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-400"><ImageIcon size={16} /></span>}
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">{product.name}</p>
                      {product.slug && <p className="text-xs text-slate-400">/shop/{product.slug}</p>}
                    </div>
                  </div>
                </td>
                <td className="px-4 py-4 text-xs text-slate-500">{product.categoryName || '—'}{product.subcategoryName ? ` · ${product.subcategoryName}` : ''}</td>
                <td className="px-4 py-4 font-semibold text-slate-800">{product.price.toLocaleString()} {product.currency}</td>
                <td className="px-4 py-4 text-xs text-slate-500">{product.images.length} {product.images.length === 1 ? 'image' : 'images'} · {product.variants?.length ?? 0} variants</td>
                <td className="px-4 py-4"><span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${product.status === 'PUBLISHED' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{product.status}</span></td>
                <td className="px-4 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <button onClick={() => setEditing(product)} className="flex items-center gap-1 rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700"><Pencil size={12} />Edit</button>
                    <button onClick={() => void publish(product)} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${product.status === 'PUBLISHED' ? 'bg-slate-100 text-slate-700' : 'bg-emerald-600 text-white'}`}>{product.status === 'PUBLISHED' ? 'Unpublish' : 'Publish'}</button>
                    {product.status === 'PUBLISHED' && product.slug && <Link to={`/shop/${product.slug}`} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-emerald-700">View live</Link>}
                    <button onClick={() => void addVariant(product)} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700">Variant</button>
                    <button onClick={() => void remove(product)} className="flex items-center gap-1 rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600"><Trash2 size={12} />Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {products.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No products yet. Add your first draft above.</p>}
      </div>
      {editing && <ProductEditModal product={editing} categories={categories} onClose={() => setEditing(null)} onSaved={(updated) => { setProducts((current) => current.map((item) => (item.id === updated.id ? updated : item))); setEditing(null); }} />}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { ImageIcon, Plus, X } from 'lucide-react';
import { productsApi, type Category, type Product } from '../../services/products';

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

interface Props {
  product: Product;
  categories: Category[];
  onClose: () => void;
  onSaved: (product: Product) => void;
}

/**
 * Edit an existing product: metadata, media and cover image. New uploads are
 * appended through the images endpoint (existing image ids survive), removed
 * images are deleted individually, and the cover is switched explicitly — so
 * the storefront reflects every change as soon as the form saves.
 */
export function ProductEditModal({ product, categories, onClose, onSaved }: Props) {
  const [name, setName] = useState(product.name);
  const [price, setPrice] = useState(String(product.price));
  const [location, setLocation] = useState(product.location);
  const [categoryId, setCategoryId] = useState(product.categoryId ?? '');
  const [subcategoryId, setSubcategoryId] = useState(product.subcategoryId ?? '');
  const [description, setDescription] = useState(product.description ?? '');
  const [images, setImages] = useState(product.images);
  const [pending, setPending] = useState<File[]>([]);
  const [coverId, setCoverId] = useState(product.images.find((image) => image.isCover)?.id ?? null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const selectedCategory = categories.find((category) => category.id === categoryId);
  const previews = useMemo(() => pending.map((file) => ({ file, url: URL.createObjectURL(file) })), [pending]);
  const removedIds = product.images.filter((image) => !images.some((item) => item.id === image.id)).map((image) => image.id);
  const count = images.length + pending.length;

  useEffect(() => () => { previews.forEach((preview) => URL.revokeObjectURL(preview.url)); }, [previews]);

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    setPending((current) => [...current, ...pickFiles(event.target.files)]);
    event.target.value = '';
  };
  const remove = (imageId: string) => {
    const next = images.filter((image) => image.id !== imageId);
    setImages(next);
    setCoverId((current) => (current === imageId ? (next[0]?.id ?? null) : current));
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (name.trim().length < 2 || location.trim().length < 2 || !Number.isInteger(Number(price)) || Number(price) < 0) {
      setError('Product name, location, and a valid price are required.');
      return;
    }
    setBusy(true);
    try {
      await productsApi.update(product.id, { name: name.trim(), price: Number(price), location: location.trim(), categoryId: categoryId || undefined, subcategoryId: subcategoryId || undefined, description: description.trim() || undefined });
      if (pending.length) await productsApi.addImages(product.id, await upload(pending));
      for (const imageId of removedIds) await productsApi.deleteImage(product.id, imageId);
      if (coverId && images.some((image) => image.id === coverId)) await productsApi.coverImage(product.id, coverId);
      const refreshed = await productsApi.mine();
      onSaved(refreshed.find((item) => item.id === product.id) ?? product);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="edit-product-title" onClick={onClose}>
      <form onSubmit={save} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="edit-product-title" className="text-lg font-bold text-white">Edit product</h2>
            <p className="mt-1 text-sm text-slate-400">Published products update the storefront immediately; drafts stay hidden until you publish.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-slate-400 transition hover:text-white"><X size={18} /></button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="sm:col-span-2">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Product name</span>
            <input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Price (RWF)</span>
            <input required type="number" min={0} value={price} onChange={(event) => setPrice(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Location</span>
            <input required minLength={2} value={location} onChange={(event) => setLocation(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Category</span>
            <select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setSubcategoryId(''); }} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none">
              <option value="">Uncategorized</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Subcategory</span>
            <select value={subcategoryId} disabled={!selectedCategory} onChange={(event) => setSubcategoryId(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none disabled:opacity-50">
              <option value="">None</option>
              {selectedCategory?.subcategories.map((subcategory) => <option key={subcategory.id} value={subcategory.id}>{subcategory.name}</option>)}
            </select>
          </label>
          <label className="sm:col-span-3">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-400">Description</span>
            <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-emerald-400/60" />
          </label>
        </div>
        <section className="mt-6 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white"><ImageIcon size={15} /> Images</h3>
              <p className="text-xs text-slate-400">{count} of {MAX_IMAGES} · click a photo to set it as the cover</p>
            </div>
            <button type="button" disabled={count >= MAX_IMAGES} onClick={() => input.current?.click()} className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 disabled:opacity-50">
              <Plus size={14} />Add images
            </button>
            <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={pick} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
            {images.map((image) => (
              <div key={image.id} className="group relative aspect-square overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
                <img src={image.url} alt={product.name} className="h-full w-full object-cover" />
                {coverId === image.id && <span className="absolute left-1.5 top-1.5 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950">Cover</span>}
                <button type="button" onClick={() => remove(image.id)} aria-label="Remove image" className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white opacity-0 transition group-hover:opacity-100">
                  <X size={13} />
                </button>
                <button type="button" onClick={() => setCoverId(image.id)} className={`absolute inset-x-0 bottom-0 py-1.5 text-[10px] font-bold ${coverId === image.id ? 'bg-emerald-500 text-slate-950' : 'bg-black/60 text-white opacity-0 group-hover:opacity-100'}`}>
                  {coverId === image.id ? 'Cover image' : 'Set cover'}
                </button>
              </div>
            ))}
            {previews.map((preview) => (
              <div key={`${preview.file.name}-${preview.file.lastModified}`} className="relative aspect-square overflow-hidden rounded-lg border border-emerald-500/40 bg-slate-950">
                <img src={preview.url} alt="New upload" className="h-full w-full object-cover" />
                <button type="button" onClick={() => setPending((current) => current.filter((file) => file !== preview.file))} aria-label="Remove pending image" className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white">
                  <X size={13} />
                </button>
              </div>
            ))}
            {count === 0 && <p className="col-span-full rounded-lg border border-dashed border-slate-700 py-8 text-center text-xs text-slate-500">No images yet. Add photos from your device.</p>}
          </div>
        </section>
        {error && <p className="mt-4 rounded-lg border border-rose-900 bg-rose-950/40 px-3 py-2 text-sm text-rose-300">{error}</p>}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300">Cancel</button>
          <button disabled={busy} className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-60">{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      </form>
    </div>
  );
}

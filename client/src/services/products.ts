export interface Category { id: string; name: string; slug: string; isActive?: boolean; subcategories: { id: string; name: string; slug: string }[] }
export interface Product { id: string; name: string; slug: string; sku?: string; description?: string; price: number; currency: string; categoryId?: string; categoryName?: string; subcategoryId?: string; subcategoryName?: string; location: string; condition: string; availability: string; status: 'DRAFT' | 'PUBLISHED'; images: { id: string; url: string; sortOrder: number; isCover: boolean }[]; variants?: ProductVariant[] }
export interface ProductVariant { id: string; sku: string; color?: string; size?: string; storage?: string; model?: string; price?: number; stock: number; availability: string; isActive: boolean }
const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
async function request<T>(path: string, init: RequestInit = {}, scope = 'vendor'): Promise<T> { const response = await fetch(`${API_URL}/api${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Session-Scope': scope, ...(init.headers ?? {}) } }); const body = await response.json().catch(() => null); if (!response.ok) throw new Error(Array.isArray(body?.message) ? body.message.join(', ') : body?.message || 'Product request failed'); return body as T; }
function mapProduct(row: any): Product { return { id: row.id, name: row.name, slug: row.slug, sku: row.sku ?? undefined, description: row.description ?? undefined, price: Number(row.price), currency: row.currency ?? 'RWF', categoryId: row.categoryId, categoryName: row.categoryName, subcategoryId: row.subcategoryId, subcategoryName: row.subcategoryName, location: row.location ?? '', condition: row.condition ?? 'NEW', availability: row.availability ?? 'IN_STOCK', status: row.status, images: row.images ?? [], variants: row.variants ?? [] }; }
function mapCategory(row: any): Category { return { id: row.id, name: row.name, slug: row.slug, isActive: row.isActive ?? true, subcategories: row.subcategories ?? [] }; }
export const productsApi = {
  async categories() { return (await request<any[]>('/categories', {}, '')).map(mapCategory); },
  async toggleCategory(id: string, isActive: boolean) { return request<{ id: string; isActive: boolean }>(`/categories/admin/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) }, 'admin'); },
  async createSubcategory(categoryId: string, name: string) { return request<{ id: string; name: string; slug: string }>(`/categories/admin/${categoryId}/subcategories`, { method: 'POST', body: JSON.stringify({ name }) }, 'admin'); },
  async deleteCategory(id: string) { return request<{ deleted: boolean }>(`/categories/admin/${id}`, { method: 'DELETE' }, 'admin'); },
  async deleteSubcategory(categoryId: string, subcategoryId: string) { return request<{ deleted: boolean }>(`/categories/admin/${categoryId}/subcategories/${subcategoryId}`, { method: 'DELETE' }, 'admin'); },
  async createCategory(name: string) { return mapCategory(await request<any>('/categories/admin', { method: 'POST', body: JSON.stringify({ name }) }, 'admin')); },
  async mine() { return (await request<any[]>('/products/mine')).map(mapProduct); },
  async create(input: Record<string, unknown>) { return mapProduct(await request<any>('/products', { method: 'POST', body: JSON.stringify(input) })); },
  async update(id: string, input: Record<string, unknown>) { return mapProduct(await request<any>(`/products/${id}`, { method: 'PATCH', body: JSON.stringify(input) })); },
  async remove(id: string) { return request<{ deleted: boolean }>(`/products/${id}`, { method: 'DELETE' }); },
  async publish(id: string, status: 'DRAFT' | 'PUBLISHED') { return mapProduct(await request<any>(`/products/${id}/publish`, { method: 'POST', body: JSON.stringify({ status }) })); },
  async signCloudinaryUpload() { return request<{ cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string; uploadUrl: string }>('/products/images/sign', { method: 'POST' }); },
  async uploadToCloudinary(file: File): Promise<string> { const signed = await this.signCloudinaryUpload(); const form = new FormData(); form.append('file', file); form.append('api_key', signed.apiKey); form.append('timestamp', String(signed.timestamp)); form.append('folder', signed.folder); form.append('signature', signed.signature); const response = await fetch(signed.uploadUrl, { method: 'POST', body: form }); const body = await response.json(); if (!response.ok || !body.secure_url) throw new Error(body?.error?.message || 'Cloudinary upload failed'); return String(body.secure_url); },
  async addImages(id: string, urls: string[]) { return mapProduct(await request<any>(`/products/${id}/images`, { method: 'POST', body: JSON.stringify({ urls }) })); },
  async deleteImage(id: string, imageId: string) { return request<{ deleted: boolean }>(`/products/${id}/images/${imageId}`, { method: 'DELETE' }); },
  async reorderImages(id: string, imageIds: string[]) { return mapProduct(await request<any>(`/products/${id}/images/reorder`, { method: 'POST', body: JSON.stringify({ imageIds }) })); },
  async coverImage(id: string, imageId: string) { return mapProduct(await request<any>(`/products/${id}/images/cover`, { method: 'POST', body: JSON.stringify({ imageId }) })); },
  async variants(id: string) { return (await request<any[]>(`/products/${id}/variants`)).map((variant) => variant); },
  async addVariant(id: string, input: Record<string, unknown>) { return request<ProductVariant>(`/products/${id}/variants`, { method: 'POST', body: JSON.stringify(input) }); },
  async removeVariant(id: string, variantId: string) { return request<{ deleted: boolean }>(`/products/${id}/variants/${variantId}`, { method: 'DELETE' }); },
};

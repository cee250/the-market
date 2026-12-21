const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export type AdvertisementPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

/** Full admin record, including pricing and the internal note. */
export interface Advertisement {
  id: string;
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  /** Agreed price for the placement. */
  amount: number;
  /** Money actually received so far. */
  amountPaid: number;
  /** amount − amountPaid; negative means overpaid. */
  balance: number;
  currency: string;
  paymentStatus: AdvertisementPaymentStatus;
  expiresAt: string | null;
  expired: boolean;
  isActive: boolean;
  sortOrder: number;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Storefront shape — the public endpoint never sends pricing or notes. */
export interface PublicAdvertisement {
  id: string;
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl: string | null;
  sortOrder: number;
}

export interface AdvertisementInput {
  advertiserName: string;
  title: string;
  imageUrl: string;
  linkUrl?: string | null;
  amount: number;
  amountPaid?: number;
  currency?: string;
  expiresAt?: string | null;
  isActive?: boolean;
  sortOrder?: number;
  adminNote?: string | null;
}

async function request<T>(path: string, init?: RequestInit, scope?: 'admin'): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(scope ? { 'X-Session-Scope': scope } : {}), ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || 'The request could not be completed');
  }
  return response.json() as Promise<T>;
}

export const advertisementsApi = {
  publicList: () => request<PublicAdvertisement[]>('/advertisements/public'),
  adminList: () => request<Advertisement[]>('/advertisements/admin', undefined, 'admin'),
  create: (input: AdvertisementInput) => request<Advertisement>('/advertisements/admin', { method: 'POST', body: JSON.stringify(input) }, 'admin'),
  update: (id: string, input: Partial<AdvertisementInput>) => request<Advertisement>(`/advertisements/admin/${id}`, { method: 'PATCH', body: JSON.stringify(input) }, 'admin'),
  remove: (id: string) => request<{ deleted: boolean }>(`/advertisements/admin/${id}`, { method: 'DELETE' }, 'admin'),
  signCloudinaryUpload: () =>
    request<{ cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string; uploadUrl: string }>(
      '/advertisements/admin/images/sign',
      { method: 'POST' },
      'admin',
    ),
  /** Direct multipart upload to the API's local picture storage (fallback path). */
  async uploadLocalImage(file: File): Promise<string> {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch(`${API_URL}/api/advertisements/admin/images/upload`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Session-Scope': 'admin' },
      body: form,
    });
    const body = (await response.json().catch(() => null)) as { url?: string; message?: string | string[] } | null;
    if (!response.ok || !body?.url) {
      const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
      throw new Error(message || 'Image upload failed');
    }
    return String(body.url);
  },
  /**
   * Uploads via signed Cloudinary when it is configured on the server;
   * when signing is unavailable (not configured), transparently falls
   * back to the API's local upload so the picture still gets stored.
   */
  async uploadToCloudinary(file: File): Promise<string> {
    const signed = await advertisementsApi.signCloudinaryUpload().catch(() => null);
    if (!signed) return advertisementsApi.uploadLocalImage(file);
    const form = new FormData();
    form.append('file', file);
    form.append('api_key', signed.apiKey);
    form.append('timestamp', String(signed.timestamp));
    form.append('folder', signed.folder);
    form.append('signature', signed.signature);
    const response = await fetch(signed.uploadUrl, { method: 'POST', body: form });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.secure_url) throw new Error(body?.error?.message || 'Image upload failed');
    return String(body.secure_url);
  },
};

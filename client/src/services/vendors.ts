const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export interface CreateVendorInput {
  name: string;
  businessName: string;
  email: string;
  phone: string;
  location: string;
  password: string;
  packageName?: string;
}

export interface ManagedVendor { id: string; userId: string; name: string; email: string; businessName: string; slug: string; phone: string; location: string; status: string; emailVerified: boolean; createdAt: string; updatedAt: string; subscriptionStartDate: string | null; subscriptionEndDate: string | null; totalProducts: number; publishedProducts: number; income: number; latestPayment: { amount: number; currency: string; status: string } | null; currentPackageId: string | null; currentPackageName: string | null; currentProductLimit: number | null }

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  if (!response.ok) { const body = await response.json().catch(() => null) as { message?: string | string[] } | null; const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message; throw new Error(message || 'The request could not be completed'); }
  return response.json() as Promise<T>;
}

export const vendorsApi = {
  create: (input: CreateVendorInput) => request<ManagedVendor>('/vendors/admin', { method: 'POST', body: JSON.stringify(input) }),
  list: () => request<ManagedVendor[]>('/vendors/admin'),
  action: (id: string, action: 'ACTIVATE' | 'SUSPEND' | 'DEACTIVATE' | 'REACTIVATE', note?: string, packageId?: string) => request<ManagedVendor>(`/vendors/admin/${id}/action`, { method: 'POST', body: JSON.stringify({ action, note, ...(packageId ? { packageId } : {}) }) }),
  changePackage: (id: string, packageId: string) => request<{ vendorId: string; packageId: string; packageName: string; productLimit: number; publishedProducts: number; overLimit: boolean }>(`/vendors/admin/${id}/package`, { method: 'POST', body: JSON.stringify({ packageId }) }),
  remove: (id: string) => request<{ deleted: boolean; id: string }>(`/vendors/admin/${id}`, { method: 'DELETE' }),
};

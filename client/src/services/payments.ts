const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export interface PaymentPackage { id: string; name: string; description: string | null; price: number; currency: string; productLimit: number; durationDays: number }
export interface VendorPayment { id: string; vendorName?: string; vendorEmail?: string; businessName?: string; vendorStatus?: string; packageName?: string; packageId: string; amount: number; currency: string; paymentMethod: string; reference?: string; notes?: string; status: 'PENDING_REVIEW' | 'VERIFIED' | 'REJECTED'; submittedAt: string; paymentDueAt?: string | null; packagePrice?: number | null; adminNote?: string | null; reviewedAt?: string; reviewerName?: string; reviewNote?: string }

async function request<T>(path: string, init?: RequestInit, scope?: 'vendor' | 'admin'): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { ...init, credentials: 'include', headers: { 'Content-Type': 'application/json', ...(scope ? { 'X-Session-Scope': scope } : {}), ...(init?.headers ?? {}) } });
  if (!response.ok) { const body = await response.json().catch(() => null) as { message?: string | string[] } | null; const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message; throw new Error(message || 'The request could not be completed'); }
  return response.json() as Promise<T>;
}

export const paymentsApi = {
  packages: () => request<PaymentPackage[]>('/payments/packages', undefined, 'vendor'),
  submit: (input: { packageId: string; paymentMethod: string; reference?: string; notes?: string }) => request<VendorPayment>('/payments/vendor', { method: 'POST', body: JSON.stringify(input) }, 'vendor'),
  mine: () => request<VendorPayment[]>('/payments/vendor', undefined, 'vendor'),
  adminList: () => request<VendorPayment[]>('/payments/admin', undefined, 'admin'),
  review: (id: string, decision: 'VERIFIED' | 'REJECTED', reviewNote?: string, options?: { amount?: number; paymentDueAt?: string; adminNote?: string }) => request<VendorPayment>(`/payments/admin/${id}/review`, { method: 'POST', body: JSON.stringify({ decision, reviewNote, ...(options?.amount !== undefined ? { amount: options.amount } : {}), ...(options?.paymentDueAt ? { paymentDueAt: options.paymentDueAt } : {}), ...(options?.adminNote !== undefined ? { adminNote: options.adminNote } : {}) }) }, 'admin'),
  adjust: (id: string, input: { amount?: number; paymentDueAt?: string; adminNote?: string }) => request<VendorPayment>(`/payments/admin/${id}/adjust`, { method: 'POST', body: JSON.stringify(input) }, 'admin'),
  extend: (id: string, options?: { days?: number; dueAt?: string }) => request<VendorPayment>(`/payments/admin/${id}/extend`, { method: 'POST', body: JSON.stringify(options?.dueAt ? { dueAt: options.dueAt } : options?.days ? { days: options.days } : {}) }, 'admin'),
};

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');

export interface AnalyticsReport {
  scope: 'vendor' | 'platform';
  totalOrders: number;
  completedOrders: number;
  unitsSold: number;
  revenue: number;
  averageOrderValue: number;
  topProducts: { name: string; unitsSold: number; revenue: number }[];
}

async function request<T>(path: string, scope: 'vendor' | 'admin'): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, { credentials: 'include', headers: { 'X-Session-Scope': scope } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || 'Unable to load analytics');
  }
  return response.json() as Promise<T>;
}

export const analyticsApi = {
  vendor: () => request<AnalyticsReport>('/analytics/vendor', 'vendor'),
  admin: () => request<AnalyticsReport>('/analytics/admin', 'admin'),
};

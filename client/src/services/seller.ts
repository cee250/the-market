import { analyticsApi, type AnalyticsReport } from './analytics';
import { fulfillmentApi } from './fulfillment';
import { productsApi, type Product } from './products';

export interface SellerOrderItem { productName: string; quantity: number; unitPrice: number; subtotal: number }
export interface SellerOrder { id: string; customerName: string; customerLocation: string; createdAt: string; status: string; items: SellerOrderItem[]; total: number }
export interface SellerAnalytics { totalOrders: number; completedOrders: number; unitsSold: number; revenue: number; averageOrderValue: number; pendingOrders: number; topProducts: { name: string; unitsSold: number; revenue: number }[]; recentRevenue: { label: string; value: number }[] }

const money = (value: number) => Math.round(value);

/** Products owned by the signed-in vendor, straight from the products API. */
export async function getSellerProducts(): Promise<Product[]> {
  return productsApi.mine();
}

/** The vendor's real sub-orders, mapped from `/vendor-orders`. */
export async function getSellerOrders(): Promise<SellerOrder[]> {
  const rows = await fulfillmentApi.list();
  return rows.map((row) => ({
    id: row.id,
    customerName: row.customer_name,
    customerLocation: row.delivery_address,
    createdAt: row.order_created_at ?? '',
    status: row.status,
    items: row.items.map((item) => ({ productName: item.product_name, quantity: item.quantity, unitPrice: item.unit_price, subtotal: item.subtotal })),
    total: row.items.reduce((sum, item) => sum + item.subtotal, 0),
  }));
}

/** Persists a fulfillment transition, then reloads the vendor's orders. */
export async function updateSellerOrderStatus(id: string, status: string): Promise<SellerOrder[]> {
  await fulfillmentApi.status(id, status);
  return getSellerOrders();
}

/**
 * Vendor analytics from the analytics API. The API does not return a
 * day-by-day series, so the 7-day sparkline is derived from the vendor's own
 * delivered orders rather than from placeholder data.
 */
export async function getSellerAnalytics(orders?: SellerOrder[]): Promise<SellerAnalytics> {
  const [report, resolvedOrders] = await Promise.all([analyticsApi.vendor(), orders ? Promise.resolve(orders) : getSellerOrders()]);
  const recentRevenue = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(Date.now() - (6 - index) * 86400000);
    const day = date.toISOString().slice(0, 10);
    const value = resolvedOrders
      .filter((order) => order.status === 'DELIVERED' && order.createdAt.slice(0, 10) === day)
      .reduce((sum, order) => sum + order.total, 0);
    return { label: date.toLocaleDateString('en-GB', { weekday: 'short' }), value: money(value) };
  });
  const pendingOrders = resolvedOrders.filter((order) => !['DELIVERED', 'CANCELLED'].includes(order.status)).length;
  return { ...report, pendingOrders, recentRevenue };
}

export function getSellerStatusLabel(status: string) {
  return status.replaceAll('_', ' ').toLowerCase().replace(/(^| )\w/g, (letter) => letter.toUpperCase());
}

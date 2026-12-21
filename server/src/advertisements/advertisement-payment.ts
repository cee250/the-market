/**
 * Payment state for a single advertisement placement.
 *
 * Derived from the agreed price (`amount`) and what has actually been
 * received (`amountPaid`) rather than stored, so corrections to either
 * figure are reflected immediately:
 * - UNPAID   — nothing received yet for a priced placement
 * - PARTIAL  — something received, but less than the agreed price
 * - PAID     — received in full (or the placement is free)
 */
export type AdvertisementPaymentStatus = 'UNPAID' | 'PARTIAL' | 'PAID';

export function advertisementPaymentStatus(amount: number, amountPaid: number): AdvertisementPaymentStatus {
  if (amountPaid <= 0) return amount > 0 ? 'UNPAID' : 'PAID';
  return amountPaid >= amount ? 'PAID' : 'PARTIAL';
}

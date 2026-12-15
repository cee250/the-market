import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AuthUser } from '../auth/auth.service';

const PAYMENT_DUE_DAYS = 7;

function parseDeadline(value?: string | null): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new BadRequestException('Payment deadline is not a valid date');
  return parsed;
}

interface PackageRow {
  id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  product_limit: number;
  duration_days: number;
}

@Injectable()
export class PaymentsService {
  constructor(private readonly db: DatabaseService) {}

  async listPackages() {
    const rows = (await this.db.connection('packages').where({ is_active: true }).orderBy('price', 'asc')) as PackageRow[];
    return rows.map((row) => ({ id: row.id, name: row.name, description: row.description, price: row.price, currency: row.currency, productLimit: row.product_limit, durationDays: row.duration_days }));
  }

  async createPayment(user: AuthUser, input: { packageId: string; paymentMethod: string; reference?: string; notes?: string }, ipAddress?: string, userAgent?: string) {
    if (user.role !== 'VENDOR') throw new ForbiddenException('Only vendors can submit vendor payments');
    const vendor = await this.db.connection('vendor_profiles').where({ user_id: user.id }).first();
    if (!vendor) throw new NotFoundException('Vendor profile not found');
    if (!['PENDING_PAYMENT', 'REJECTED'].includes(String(vendor.status))) throw new BadRequestException('This vendor account is not awaiting payment');
    const packageRow = (await this.db.connection('packages').where({ id: input.packageId, is_active: true }).first()) as PackageRow | undefined;
    if (!packageRow) throw new BadRequestException('Selected package is not available');
    if (!input.paymentMethod?.trim()) throw new BadRequestException('Payment method is required');

    const [payment] = await this.db.tx(async (trx) => {
      const [created] = await trx('vendor_payments').insert({ vendor_profile_id: vendor.id, package_id: packageRow.id, amount: packageRow.price, currency: packageRow.currency, payment_method: input.paymentMethod.trim(), reference: input.reference?.trim() || null, notes: input.notes?.trim() || null, payment_due_at: trx.raw("now() + interval '7 days'") }).returning('*');
      await trx('audit_logs').insert({ actor_id: user.id, action: 'VENDOR_PAYMENT_SUBMITTED', entity: 'vendor_payment', entity_id: created.id, metadata: { packageId: packageRow.id, amount: packageRow.price, currency: packageRow.currency, paymentMethod: input.paymentMethod.trim(), ipAddress, userAgent } });
      return [created];
    });
    return this.toPaymentDto({ ...payment, package_name: packageRow.name, package_price: packageRow.price });
  }

  async listForVendor(user: AuthUser) {
    const rows = await this.db.connection('vendor_payments as p')
      .join('vendor_profiles as vp', 'vp.id', 'p.vendor_profile_id')
      .join('packages as pkg', 'pkg.id', 'p.package_id')
      .where('vp.user_id', user.id)
      .select('p.*', 'vp.business_name', 'pkg.name as package_name')
      .orderBy('p.submitted_at', 'desc');
    return rows.map((row) => this.toPaymentDto(row));
  }

  async listForAdmin() {
    const rows = await this.db.connection('vendor_payments as p')
      .join('vendor_profiles as vp', 'vp.id', 'p.vendor_profile_id')
      .join('users as u', 'u.id', 'vp.user_id')
      .join('packages as pkg', 'pkg.id', 'p.package_id')
      .leftJoin('users as reviewer', 'reviewer.id', 'p.reviewed_by')
      .select('p.*', 'vp.business_name', 'vp.status as vendor_status', 'u.name as vendor_name', 'u.email as vendor_email', 'pkg.name as package_name', 'pkg.price as package_price', 'reviewer.name as reviewer_name')
      .orderBy([{ column: 'p.status', order: 'asc' }, { column: 'p.submitted_at', order: 'desc' }]);
    return rows.map((row) => this.toPaymentDto(row));
  }

  async reviewPayment(admin: AuthUser, paymentId: string, decision: 'VERIFIED' | 'REJECTED', reviewNote?: string, input?: { amount?: number; paymentDueAt?: string | null; adminNote?: string | null }) {
    if (admin.role !== 'ADMIN') throw new ForbiddenException('Only admins can review vendor payments');
    const payment = await this.db.connection('vendor_payments').where({ id: paymentId }).first();
    if (!payment) throw new NotFoundException('Payment record not found');
    if (payment.status !== 'PENDING_REVIEW') throw new BadRequestException('This payment has already been reviewed');
    if (input?.amount !== undefined && (!Number.isFinite(input.amount) || input.amount < 0)) throw new BadRequestException('Amount must be a non-negative number');
    const deadline = parseDeadline(input?.paymentDueAt);
    const nextVendorStatus = decision === 'VERIFIED' ? 'PENDING_APPROVAL' : 'PENDING_PAYMENT';
    const updates: Record<string, unknown> = { status: decision, reviewed_at: this.db.connection.fn.now(), reviewed_by: admin.id, review_note: reviewNote?.trim() || null };
    if (input?.amount !== undefined) updates.amount = Math.round(input.amount);
    if (input?.paymentDueAt !== undefined) updates.payment_due_at = deadline;
    if (input?.adminNote !== undefined) updates.admin_note = (input.adminNote ?? '').trim() || null;
    await this.db.tx(async (trx) => {
      await trx('vendor_payments').where({ id: paymentId }).update(updates);
      await trx('vendor_profiles').where({ id: payment.vendor_profile_id }).update({ status: nextVendorStatus, updated_at: trx.fn.now() });
      await trx('audit_logs').insert({ actor_id: admin.id, action: `VENDOR_PAYMENT_${decision}`, entity: 'vendor_payment', entity_id: paymentId, metadata: { vendorProfileId: payment.vendor_profile_id, reviewNote: reviewNote?.trim() || null, amount: updates.amount ?? null, paymentDueAt: updates.payment_due_at instanceof Date ? updates.payment_due_at.toISOString() : null, adminNote: updates.admin_note ?? null } });
    });
    const updated = await this.db.connection('vendor_payments as p').join('vendor_profiles as vp', 'vp.id', 'p.vendor_profile_id').join('users as u', 'u.id', 'vp.user_id').join('packages as pkg', 'pkg.id', 'p.package_id').where('p.id', paymentId).select('p.*', 'vp.business_name', 'vp.status as vendor_status', 'u.name as vendor_name', 'u.email as vendor_email', 'pkg.name as package_name', 'pkg.price as package_price').first();
    return this.toPaymentDto(updated);
  }

  async adjustPayment(admin: AuthUser, paymentId: string, input?: { amount?: number; paymentDueAt?: string | null; adminNote?: string | null }) {
    if (admin.role !== 'ADMIN') throw new ForbiddenException('Only admins can adjust vendor payments');
    const payment = await this.db.connection('vendor_payments').where({ id: paymentId }).first();
    if (!payment) throw new NotFoundException('Payment record not found');
    const updates: Record<string, unknown> = {};
    if (input?.amount !== undefined) {
      if (!Number.isFinite(input.amount) || input.amount < 0) throw new BadRequestException('Amount must be a non-negative number');
      updates.amount = Math.round(input.amount);
    }
    if (input?.paymentDueAt !== undefined) updates.payment_due_at = parseDeadline(input.paymentDueAt);
    if (input?.adminNote !== undefined) updates.admin_note = (input.adminNote ?? '').trim() || null;
    if (Object.keys(updates).length === 0) throw new BadRequestException('Provide an amount, a payment deadline, or a note to update');
    await this.db.connection('vendor_payments').where({ id: paymentId }).update(updates);
    await this.db.connection('audit_logs').insert({ actor_id: admin.id, action: 'VENDOR_PAYMENT_ADJUSTED', entity: 'vendor_payment', entity_id: paymentId, metadata: { vendorProfileId: payment.vendor_profile_id, amount: updates.amount ?? null, paymentDueAt: updates.payment_due_at instanceof Date ? updates.payment_due_at.toISOString() : null, adminNote: updates.admin_note ?? null } });
    const updated = await this.db.connection('vendor_payments as p').join('vendor_profiles as vp', 'vp.id', 'p.vendor_profile_id').join('users as u', 'u.id', 'vp.user_id').join('packages as pkg', 'pkg.id', 'p.package_id').where('p.id', paymentId).select('p.*', 'vp.business_name', 'vp.status as vendor_status', 'u.name as vendor_name', 'u.email as vendor_email', 'pkg.name as package_name', 'pkg.price as package_price').first();
    return this.toPaymentDto(updated);
  }

  async extendPayment(admin: AuthUser, paymentId: string, input?: { days?: number; dueAt?: string | null }) {
    if (admin.role !== 'ADMIN') throw new ForbiddenException('Only admins can extend payment deadlines');
    const payment = await this.db.connection('vendor_payments').where({ id: paymentId }).first();
    if (!payment) throw new NotFoundException('Payment record not found');
    if (payment.status !== 'PENDING_REVIEW') throw new BadRequestException('Only payments awaiting review can be extended');
    const updates: Record<string, unknown> = {};
    if (input?.dueAt !== undefined) {
      updates.payment_due_at = parseDeadline(input.dueAt);
    } else {
      const extra = Math.min(30, Math.max(1, Number(input?.days) || PAYMENT_DUE_DAYS));
      updates.payment_due_at = this.db.connection.raw(`greatest(coalesce(payment_due_at, now()), now()) + make_interval(days => ?)`, [extra]);
    }
    await this.db.connection('vendor_payments').where({ id: paymentId }).update(updates);
    await this.db.connection('audit_logs').insert({ actor_id: admin.id, action: 'VENDOR_PAYMENT_DEADLINE_EXTENDED', entity: 'vendor_payment', entity_id: paymentId, metadata: { vendorProfileId: payment.vendor_profile_id, dueAt: updates.payment_due_at instanceof Date ? updates.payment_due_at.toISOString() : null, addedDays: input?.dueAt === undefined ? Math.min(30, Math.max(1, Number(input?.days) || PAYMENT_DUE_DAYS)) : null } });
    const updated = await this.db.connection('vendor_payments as p').join('vendor_profiles as vp', 'vp.id', 'p.vendor_profile_id').join('users as u', 'u.id', 'vp.user_id').join('packages as pkg', 'pkg.id', 'p.package_id').where('p.id', paymentId).select('p.*', 'vp.business_name', 'vp.status as vendor_status', 'u.name as vendor_name', 'u.email as vendor_email', 'pkg.name as package_name', 'pkg.price as package_price').first();
    return this.toPaymentDto(updated);
  }

  async createOrderPayment(user: AuthUser, orderId: string, provider: string) {
    const order = await this.db.connection('orders').where({ id: orderId, user_id: user.id }).first();
    if (!order) throw new NotFoundException('Order not found');
    if (order.status !== 'PENDING_PAYMENT') throw new BadRequestException('Order is not awaiting payment');
    const [payment] = await this.db.connection('order_payments').insert({ order_id: order.id, amount: order.total, currency: order.currency, provider: provider.trim(), status: 'PENDING' }).returning('*');
    return payment;
  }

  async verifyOrderPayment(admin: AuthUser, paymentId: string, status: 'PAID' | 'FAILED', providerReference?: string, failureReason?: string) {
    if (admin.role !== 'ADMIN') throw new ForbiddenException('Only admins can verify marketplace payments');
    const payment = await this.db.connection('order_payments').where({ id: paymentId }).first();
    if (!payment) throw new NotFoundException('Order payment not found');
    if (payment.status !== 'PENDING') throw new BadRequestException('Order payment has already been resolved');
    await this.db.tx(async (trx) => {
      await trx('order_payments').where({ id: paymentId }).update({ status, provider_reference: providerReference?.trim() || null, failure_reason: failureReason?.trim() || null, verified_by: admin.id, verified_at: trx.fn.now(), updated_at: trx.fn.now() });
      await trx('orders').where({ id: payment.order_id }).update({ status: status === 'PAID' ? 'PAID' : 'CANCELLED', updated_at: trx.fn.now() });
    });
    return this.db.connection('order_payments').where({ id: paymentId }).first();
  }

  private toPaymentDto(row: any) {
    return { id: row.id, vendorName: row.vendor_name, vendorEmail: row.vendor_email, businessName: row.business_name, vendorStatus: row.vendor_status, packageName: row.package_name, packagePrice: row.package_price ?? null, packageId: row.package_id, amount: row.amount, currency: row.currency, paymentMethod: row.payment_method, reference: row.reference, notes: row.notes, status: row.status, submittedAt: row.submitted_at, paymentDueAt: row.payment_due_at, adminNote: row.admin_note ?? null, reviewedAt: row.reviewed_at, reviewerName: row.reviewer_name, reviewNote: row.review_note };
  }
}

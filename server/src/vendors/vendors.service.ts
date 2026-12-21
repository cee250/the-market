import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../auth/auth.service';
import { DatabaseService } from '../database/database.service';
import { PackagesService } from '../packages/packages.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import * as bcrypt from 'bcryptjs';

type VendorStatus = 'PENDING_PAYMENT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' | 'SUSPENDED' | 'DEACTIVATED';
type VendorAction = 'ACTIVATE' | 'SUSPEND' | 'DEACTIVATE' | 'REACTIVATE';

const transitions: Record<VendorAction, { from: VendorStatus[]; to: VendorStatus }> = {
  ACTIVATE: { from: ['PENDING_PAYMENT', 'PENDING_APPROVAL'], to: 'ACTIVE' },
  SUSPEND: { from: ['ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'PENDING_APPROVAL'], to: 'SUSPENDED' },
  DEACTIVATE: { from: ['PENDING_PAYMENT', 'PENDING_APPROVAL', 'ACTIVE', 'EXPIRING_SOON', 'EXPIRED', 'SUSPENDED'], to: 'DEACTIVATED' },
  REACTIVATE: { from: ['SUSPENDED', 'DEACTIVATED'], to: 'ACTIVE' },
};

@Injectable()
export class VendorsService {
  constructor(private readonly db: DatabaseService, private readonly packages: PackagesService, private readonly subscriptions: SubscriptionsService) {}

  async listVendors(admin: AuthUser) {
    this.assertAdmin(admin);
    const rows = await this.vendorListQuery().orderBy('vp.created_at', 'desc');
    return rows.map((row) => this.toDto(row));
  }

  private vendorListQuery() {
    const latestAmount = this.db.connection('vendor_payments as latest_amount').select('latest_amount.amount').whereRaw('latest_amount.vendor_profile_id = vp.id').orderBy('latest_amount.submitted_at', 'desc').limit(1);
    const latestCurrency = this.db.connection('vendor_payments as latest_currency').select('latest_currency.currency').whereRaw('latest_currency.vendor_profile_id = vp.id').orderBy('latest_currency.submitted_at', 'desc').limit(1);
    const latestStatus = this.db.connection('vendor_payments as latest_status').select('latest_status.status').whereRaw('latest_status.vendor_profile_id = vp.id').orderBy('latest_status.submitted_at', 'desc').limit(1);
    const totalProducts = this.db.connection('products as product_count').count('*').whereRaw('product_count.vendor_profile_id = vp.id');
    const publishedProducts = this.db.connection('products as published_count').count('*').whereRaw("published_count.vendor_profile_id = vp.id AND published_count.status = 'PUBLISHED'");
    const income = this.db.connection('vendor_orders as income_orders').sum('income_orders.subtotal').join('orders as income_parent', 'income_parent.id', 'income_orders.order_id').whereRaw('income_orders.vendor_profile_id = vp.id').whereNot('income_parent.status', 'CANCELLED');
    const subscriptionStart = this.db.connection('subscriptions as current_subscription').select('current_subscription.start_date').whereRaw('current_subscription.vendor_profile_id = vp.id').limit(1);
    const subscriptionEnd = this.db.connection('subscriptions as current_subscription_end').select('current_subscription_end.end_date').whereRaw('current_subscription_end.vendor_profile_id = vp.id').limit(1);
    const currentPackageId = this.db.connection('vendor_entitlements as current_entitlement').select('current_entitlement.package_id').whereRaw('current_entitlement.vendor_profile_id = vp.id').limit(1);
    const currentPackageName = this.db.connection('vendor_entitlements as current_entitlement_name').join('packages as current_package', 'current_package.id', 'current_entitlement_name.package_id').select('current_package.name').whereRaw('current_entitlement_name.vendor_profile_id = vp.id').limit(1);
    const currentProductLimit = this.db.connection('vendor_entitlements as current_entitlement_limit').join('packages as current_package_limit', 'current_package_limit.id', 'current_entitlement_limit.package_id').select('current_package_limit.product_limit').whereRaw('current_entitlement_limit.vendor_profile_id = vp.id').limit(1);
    return this.db.connection('vendor_profiles as vp')
      .join('users as u', 'u.id', 'vp.user_id')
      .select('vp.id', 'vp.user_id', 'vp.business_name', 'vp.slug', 'vp.phone', 'vp.location', 'vp.status', 'vp.created_at', 'vp.updated_at', 'u.name', 'u.email', 'u.email_verified_at', latestAmount.as('latest_payment_amount'), latestCurrency.as('latest_payment_currency'), latestStatus.as('latest_payment_status'), totalProducts.as('total_products'), publishedProducts.as('published_products'), income.as('income'), subscriptionStart.as('subscription_start_date'), subscriptionEnd.as('subscription_end_date'), currentPackageId.as('current_package_id'), currentPackageName.as('current_package_name'), currentProductLimit.as('current_product_limit'));
  }

  async createVendor(admin: AuthUser, input: { name: string; businessName: string; email: string; phone: string; location: string; password: string; packageName?: string }) {
    this.assertAdmin(admin);
    const email = input.email.trim().toLowerCase();
    if (input.name.trim().length < 2 || input.businessName.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email)) throw new BadRequestException('Name, business name, and a valid email are required');
    if (!input.phone.trim() || !input.location.trim()) throw new BadRequestException('Phone and location are required');
    if (input.password.length < 8) throw new BadRequestException('Password must be at least 8 characters');
    if (await this.db.connection('users').where({ email }).first()) throw new ConflictException('An account with this email already exists');

    const passwordHash = await bcrypt.hash(input.password, 12);
    const slugBase = input.businessName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vendor';
    const user = await this.db.tx(async (trx) => {
      let slug = slugBase;
      for (let suffix = 2; await trx('vendor_profiles').where({ slug }).first(); suffix += 1) slug = `${slugBase}-${suffix}`;
      const [user] = await trx('users').insert({ name: input.name.trim(), email, password_hash: passwordHash, role: 'VENDOR', is_active: false }).returning('*');
      const profile: Record<string, unknown> = { user_id: user.id, business_name: input.businessName.trim(), slug, phone: input.phone.trim(), location: input.location.trim(), status: 'PENDING_APPROVAL' };
      if (await trx.schema.hasColumn('vendor_profiles', 'requested_package_name')) profile.requested_package_name = input.packageName?.trim() || 'Basic';
      await trx('vendor_profiles').insert(profile);
      const vendor = await trx('vendor_profiles').where({ user_id: user.id }).first();
      await trx('audit_logs').insert({ actor_id: admin.id, action: 'VENDOR_CREATE', entity: 'vendor_profile', entity_id: vendor.id, metadata: { slug } });
      return user;
    });
    const row = await this.db.connection('vendor_profiles as vp').join('users as u', 'u.id', 'vp.user_id').where('vp.user_id', user.id).select('vp.*', 'u.name', 'u.email', 'u.email_verified_at').first();
    return this.toDto(row);
  }

  async transition(admin: AuthUser, vendorId: string, action: VendorAction, note?: string, packageId?: string) {
    this.assertAdmin(admin);
    const vendor = await this.db.connection('vendor_profiles').where({ id: vendorId }).first();
    if (!vendor) throw new NotFoundException('Vendor not found');
    const rule = transitions[action];
    if (!rule) throw new BadRequestException('Unsupported vendor action');
    if (!rule.from.includes(vendor.status as VendorStatus)) throw new BadRequestException(`Cannot ${action.toLowerCase()} a vendor in ${vendor.status} status`);

    await this.db.tx(async (trx) => {
      await trx('vendor_profiles').where({ id: vendorId }).update({ status: rule.to, updated_at: trx.fn.now() });
      if (rule.to === 'ACTIVE') await trx('users').where({ id: vendor.user_id }).update({ is_active: true, email_verified_at: trx.fn.now() });
      if (rule.to === 'ACTIVE' && packageId) {
        // Admin explicitly chose the package this vendor paid for: record a
        // verified payment for it when needed, then grant entitlement and
        // start the subscription from that package (not the latest payment).
        const pkg = await trx('packages').where({ id: packageId }).first();
        if (!pkg || !pkg.is_active) throw new BadRequestException('Selected package is not available');
        let payment = await trx('vendor_payments').where({ vendor_profile_id: vendorId, status: 'VERIFIED' }).orderBy('reviewed_at', 'desc').first();
        if (!payment || payment.package_id !== packageId) {
          const [created] = await trx('vendor_payments').insert({ vendor_profile_id: vendorId, package_id: packageId, amount: pkg.price, currency: pkg.currency, payment_method: 'WHATSAPP', reference: 'WHATSAPP_ADMIN_APPROVED', notes: 'Package selected by admin at activation; payment confirmed externally', status: 'VERIFIED', reviewed_at: trx.fn.now(), reviewed_by: admin.id, review_note: note?.trim() || 'Approved after WhatsApp payment confirmation' }).returning('*');
          payment = created;
        }
        await this.packages.grantEntitlementForPackage(trx, vendorId, admin.id, packageId, payment.amount, payment.currency);
        await this.subscriptions.activateForVendorWithPackage(trx, vendorId, admin.id, packageId, payment.id);
      } else if (rule.to === 'ACTIVE') {
        const verified = await trx('vendor_payments').where({ vendor_profile_id: vendorId, status: 'VERIFIED' }).first();
        if (!verified) {
          const hasRequestedPackage = await trx.schema.hasColumn('vendor_profiles', 'requested_package_name');
          const requested = hasRequestedPackage
            ? await trx('vendor_profiles as vp').join('packages as p', 'p.name', 'vp.requested_package_name').where('vp.id', vendorId).select('p.id as package_id', 'p.price', 'p.currency').first()
            : await trx('packages').where({ name: 'Basic', is_active: true }).select('id as package_id', 'price', 'currency').first();
          if (!requested) throw new BadRequestException('The vendor package is unavailable; update the package before activation');
          await trx('vendor_payments').insert({ vendor_profile_id: vendorId, package_id: requested.package_id, amount: requested.price, currency: requested.currency, payment_method: 'WHATSAPP', reference: 'WHATSAPP_ADMIN_APPROVED', notes: 'Payment confirmed externally by admin', status: 'VERIFIED', reviewed_at: trx.fn.now(), reviewed_by: admin.id, review_note: note?.trim() || 'Approved after WhatsApp payment confirmation' });
        }
        await this.packages.activateEntitlement(trx, vendorId, admin.id);
        await this.subscriptions.activateForVendor(trx, vendorId, admin.id);
      }
      if (rule.to === 'DEACTIVATED') await this.packages.deactivateEntitlement(trx, vendorId, admin.id);
      await trx('audit_logs').insert({ actor_id: admin.id, action: `VENDOR_${action}`, entity: 'vendor_profile', entity_id: vendorId, metadata: { from: vendor.status, to: rule.to, note: note?.trim() || null } });
    });
    const updated = await this.vendorListQuery().where('vp.id', vendorId).first();
    return this.toDto(updated);
  }

  /**
   * Shifts a vendor to another package. Only the entitlement/subscription
   * package assignment changes — the vendor's products (published or not)
   * are never touched. If the new limit is below the current published
   * count, existing products stay live and the vendor simply cannot
   * publish more until they are back under the limit.
   */
  async changePackage(admin: AuthUser, vendorId: string, packageId: string) {
    this.assertAdmin(admin);
    const vendor = await this.db.connection('vendor_profiles').where({ id: vendorId }).first();
    if (!vendor) throw new NotFoundException('Vendor not found');
    return this.db.tx(async (trx) => {
      const pkg = await trx('packages').where({ id: packageId }).first();
      if (!pkg) throw new NotFoundException('Package not found');
      if (!pkg.is_active) throw new BadRequestException('Selected package is not available');
      const oldEntitlement = await trx('vendor_entitlements').where({ vendor_profile_id: vendorId }).first();
      const publishedRow = await trx('products').where({ vendor_profile_id: vendorId, status: 'PUBLISHED' }).count('id as count').first();
      const publishedProducts = Number(publishedRow?.count ?? 0);
      const becomesActive = vendor.status === 'ACTIVE' || vendor.status === 'EXPIRING_SOON';
      const entitlementFields: Record<string, unknown> = {
        package_id: pkg.id,
        product_limit: pkg.product_limit,
        duration_days: pkg.duration_days,
        amount: oldEntitlement?.amount ?? pkg.price,
        currency: oldEntitlement?.currency ?? pkg.currency,
        status: becomesActive ? 'ACTIVE' : 'INACTIVE',
        updated_at: trx.fn.now(),
      };
      if (becomesActive) { entitlementFields.granted_at = trx.fn.now(); entitlementFields.revoked_at = null; }
      await trx('vendor_entitlements').insert({ vendor_profile_id: vendorId, currency: pkg.currency, amount: pkg.price, granted_at: becomesActive ? trx.fn.now() : null, ...entitlementFields }).onConflict('vendor_profile_id').merge(entitlementFields);
      const subscription = await trx('subscriptions').where({ vendor_profile_id: vendorId }).first();
      if (subscription) {
        // Keep the current period untouched — only the package assignment moves.
        await trx('subscriptions').where({ id: subscription.id }).update({ package_id: pkg.id, updated_at: trx.fn.now() });
      } else if (becomesActive) {
        const start = new Date();
        const end = new Date(start.getTime() + Number(pkg.duration_days) * 24 * 60 * 60 * 1000);
        const payment = await trx('vendor_payments').where({ vendor_profile_id: vendorId, status: 'VERIFIED', package_id: packageId }).orderBy('reviewed_at', 'desc').first();
        await trx('subscriptions').insert({ vendor_profile_id: vendorId, package_id: pkg.id, payment_id: payment?.id ?? null, amount: payment?.amount ?? pkg.price, currency: payment?.currency ?? pkg.currency, start_date: start, end_date: end, status: 'ACTIVE' });
      }
      const overLimit = publishedProducts > Number(pkg.product_limit);
      await trx('audit_logs').insert({ actor_id: admin.id, action: 'VENDOR_PACKAGE_CHANGED', entity: 'vendor_profile', entity_id: vendorId, metadata: { fromPackageId: oldEntitlement?.package_id ?? null, toPackageId: pkg.id, productLimit: pkg.product_limit, publishedProducts, overLimit } });
      return { vendorId, packageId: pkg.id, packageName: pkg.name, productLimit: Number(pkg.product_limit), publishedProducts, overLimit };
    });
  }

  async remove(admin: AuthUser, vendorId: string) {
    this.assertAdmin(admin);
    const vendor = await this.db.connection('vendor_profiles').where({ id: vendorId }).first();
    if (!vendor) throw new NotFoundException('Vendor not found');
    if (await this.db.connection('vendor_orders').where({ vendor_profile_id: vendorId }).first()) throw new BadRequestException('This vendor has order history and cannot be deleted. Deactivate it instead.');
    await this.db.tx(async (trx) => {
      await trx('vendor_payments').where({ vendor_profile_id: vendorId }).del();
      await trx('vendor_entitlements').where({ vendor_profile_id: vendorId }).del();
      await trx('subscriptions').where({ vendor_profile_id: vendorId }).del();
      await trx('vendor_profiles').where({ id: vendorId }).del();
      await trx('users').where({ id: vendor.user_id }).del();
      await trx('audit_logs').insert({ actor_id: admin.id, action: 'VENDOR_DELETE', entity: 'vendor_profile', entity_id: vendorId, metadata: {} });
    });
    return { deleted: true, id: vendorId };
  }

  private assertAdmin(user: AuthUser) {
    if (user.role !== 'ADMIN') throw new ForbiddenException('Only admins can manage vendors');
  }

  private toDto(row: any) {
    return { id: row.id, userId: row.user_id, name: row.name, email: row.email, businessName: row.business_name, slug: row.slug, phone: row.phone, location: row.location, status: row.status, emailVerified: Boolean(row.email_verified_at), createdAt: row.created_at, updatedAt: row.updated_at, subscriptionStartDate: row.subscription_start_date ?? null, subscriptionEndDate: row.subscription_end_date ?? null, latestPayment: row.latest_payment_status ? { amount: row.latest_payment_amount, currency: row.latest_payment_currency, status: row.latest_payment_status } : null, totalProducts: Number(row.total_products ?? 0), publishedProducts: Number(row.published_products ?? 0), income: Number(row.income ?? 0), currentPackageId: row.current_package_id ?? null, currentPackageName: row.current_package_name ?? null, currentProductLimit: row.current_product_limit != null ? Number(row.current_product_limit) : null };
  }
}

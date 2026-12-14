/**
 * Phase 4 follow-up — give every submitted vendor payment a review deadline so
 * admins can see how long a vendor still has to pay or resubmit. Existing
 * records are backfilled with a seven-day window measured from submission.
 *
 * @param {import('knex').Knex} knex
 */

const PAYMENT_WINDOW = '7 days';

exports.up = async (knex) => {
  await knex.schema.alterTable('vendor_payments', (t) => { t.timestamp('payment_due_at'); });
  await knex('vendor_payments').whereNull('payment_due_at').update({ payment_due_at: knex.raw(`submitted_at + interval '${PAYMENT_WINDOW}'`) });
  await knex.schema.alterTable('vendor_payments', (t) => { t.index(['status', 'payment_due_at'], 'vendor_payments_status_due_idx'); });
};

exports.down = async (knex) => {
  await knex.schema.alterTable('vendor_payments', (t) => { t.dropIndex('vendor_payments_status_due_idx'); });
  await knex.schema.alterTable('vendor_payments', (t) => { t.dropColumn('payment_due_at'); });
};

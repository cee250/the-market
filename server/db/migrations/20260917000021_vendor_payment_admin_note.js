/**
 * Phase 4 follow-up — private admin memo on payment records. Review notes are
 * shown back to the vendor; this column is internal only, so admins can leave
 * reminders such as "paid 3,000 now, 2,000 next week".
 *
 * @param {import('knex').Knex} knex
 */

exports.up = async (knex) => {
  await knex.schema.alterTable('vendor_payments', (t) => { t.text('admin_note'); });
};

exports.down = async (knex) => {
  await knex.schema.alterTable('vendor_payments', (t) => { t.dropColumn('admin_note'); });
};

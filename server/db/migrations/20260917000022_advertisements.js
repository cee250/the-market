/**
 * Advertisements — partner banners managed by admins and shown on the
 * storefront as a rotating slideshow.
 *
 * Advertisement money is tracked separately from vendor payments:
 * `amount` is the agreed price for the ad, `amount_paid` is what has
 * actually been received (they may differ, e.g. part-payment), and
 * `expires_at` is the date the placement ends — after it the ad stops
 * displaying and the advertiser is no longer a current client.
 * `admin_note` is internal only and never exposed publicly.
 *
 * @param {import('knex').Knex} knex
 */

exports.up = async (knex) => {
  await knex.schema.createTable('advertisements', (t) => {
    t.uuid('id').primary().defaultTo(knex.raw('gen_random_uuid()'));
    t.string('advertiser_name').notNullable();
    t.string('title').notNullable();
    t.text('image_url').notNullable();
    t.text('link_url');
    t.integer('amount').notNullable().defaultTo(0);
    t.integer('amount_paid').notNullable().defaultTo(0);
    t.string('currency').notNullable().defaultTo('RWF');
    t.timestamp('expires_at');
    t.boolean('is_active').notNullable().defaultTo(true);
    t.integer('sort_order').notNullable().defaultTo(0);
    t.text('admin_note');
    t.timestamp('created_at').notNullable().defaultTo(knex.fn.now());
    t.timestamp('updated_at').notNullable().defaultTo(knex.fn.now());
    t.index(['is_active', 'expires_at', 'sort_order'], 'advertisements_public_idx');
  });
};

exports.down = async (knex) => {
  await knex.schema.dropTableIfExists('advertisements');
};

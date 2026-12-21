const test = require('node:test');
const assert = require('node:assert/strict');
const { advertisementPaymentStatus } = require('../dist/advertisements/advertisement-payment.js');

test('advertisement payment status is derived from amount received vs agreed price', () => {
  assert.equal(advertisementPaymentStatus(50000, 0), 'UNPAID');
  assert.equal(advertisementPaymentStatus(50000, 20000), 'PARTIAL');
  assert.equal(advertisementPaymentStatus(50000, 50000), 'PAID');
  assert.equal(advertisementPaymentStatus(50000, 60000), 'PAID');
  assert.equal(advertisementPaymentStatus(0, 0), 'PAID');
});

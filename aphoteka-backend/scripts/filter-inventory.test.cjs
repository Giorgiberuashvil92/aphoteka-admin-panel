const { test } = require('node:test');
const assert = require('node:assert/strict');
const { inventory, plan, rollback } = require('./filter-inventory.cjs');
test('F10 isolated inventory, preserve false, refuse overwrite and verify rollback', () => {
  const snapshot = {
    fields: [{ key: 'vegan' }, { key: 'brand' }],
    groups: [{ uid: 'root', name: 'root' }],
    products: [
      {
        sku: 'demo',
        balanceCategoryUid: 'root',
        filterValues: { vegan: false, brand: 'review' },
      },
    ],
  };
  assert.deepEqual(inventory(snapshot).affected, [
    { sku: 'demo', conflicts: ['brand'], missingGroup: false },
  ]);
  const change = plan(snapshot, { vegan: 'is_vegan' });
  assert.equal(change.next.products[0].filterValues.is_vegan, false);
  assert.deepEqual(rollback(change.next, change), snapshot);
  assert.throws(() => plan(snapshot, { vegan: 'brand' }));
  assert.throws(() => rollback({}, change));
});

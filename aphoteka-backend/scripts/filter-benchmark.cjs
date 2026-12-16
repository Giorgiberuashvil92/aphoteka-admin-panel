const { search, definitions } = require('../dist/hybrid/engine.js');
const groups = [
  { uid: 'a', name: 'Parent' },
  { uid: 'b', parent: 'a', name: 'Leaf' },
];
const fields = definitions([
  {
    key: 'spf',
    type: 'select',
    options: ['30', '50'],
    label: 'SPF',
    isActive: true,
    sortOrder: 2,
  },
]);
const products = Array.from({ length: 10000 }, (_, i) => ({
  name: 'Test',
  sku: 'test-' + i,
  price: (i % 100) + 1,
  balanceCategoryUid: 'b',
  productNameBrand: 'Brand ' + (i % 11),
  filterValues: { spf: i % 2 ? '30' : '50' },
}));
const times = [];
for (let i = 0; i < 11; i++) {
  const start = performance.now();
  const result = search(products, groups, fields, {
    categoryUids: ['a'],
    filters: {
      brand: ['Brand 1', 'Brand 2'],
      spf: ['50'],
      price: { min: 10, max: 90 },
    },
  });
  if (
    result.total !==
    products.filter(
      (p) =>
        ['Brand 1', 'Brand 2'].includes(p.productNameBrand) &&
        p.filterValues.spf === '50' &&
        p.price >= 10 &&
        p.price <= 90,
    ).length
  )
    throw Error('Unexpected result');
  if (i) times.push(performance.now() - start);
}
times.sort((a, b) => a - b);
console.log({
  rows: products.length,
  runs: times.length,
  medianMs: (times[4] + times[5]) / 2,
  maxMs: times[9],
});

import { requestHybrid as web } from '../../../Norix-WebApp/src/lib/api/hybrid';
import { requestHybrid as mobile } from '../../../Kutuku-MobileApp/src/services/hybrid';
import {
  automatic,
  changes,
  completion,
  definitions,
  hierarchy,
  resolve,
  search,
} from './engine';
import type { Row, Field, Query, Rule } from './engine';
import { EditorGuard, HybridController } from './hybrid.controller';
import { mapBalanceItemToProduct } from '../balance/balance-sync.util';
import type { ExecutionContext } from '@nestjs/common';

const groups = [
  { uid: 'care', name: 'Care / Health' },
  { uid: 'skin', parent: 'care', name: 'Skin' },
  { uid: 'sun', parent: 'skin', name: 'Sun protection' },
  { uid: 'other', parent: 'skin', name: 'Other' },
];
const path = ['care', 'skin', 'sun'];
const rule: Rule = {
  uid: 'skin',
  enabled: true,
  visible: true,
  required: true,
  order: 1,
};
function custom(key: string, type: Field['type'], options: string[]): Field {
  return {
    key,
    label: key,
    type,
    options,
    sortOrder: 12,
    isActive: true,
    rules: [rule],
  };
}
const spf = custom('spf', 'select', ['30', '50']);
const fields = definitions([
  spf,
  custom('skin_type', 'multi', ['Sensitive', 'Dry']),
  custom('water_resistance', 'boolean', []),
]);
const values = { spf: '50', skin_type: ['Sensitive'], water_resistance: true };
const raw = {
  Code: 'DEMO-01',
  Name: 'Sun',
  Group: 'sun',
  Brand: 'Vichy',
  Price: 75,
  PackageWeightKg: 0.25,
  PrescriptionRequired: false,
};
const product: Row = {
  ...mapBalanceItemToProduct(raw, 0, [raw]),
  sku: raw.Code,
  name: raw.Name,
  price: 75,
  filterValues: values,
};
const rows: Row[] = [
  product,
  ...[
    { balanceCategoryUid: 'other' },
    { productNameBrand: 'Other' },
    { price: 101 },
    { filterValues: { ...values, spf: '30' } },
    { filterValues: { ...values, skin_type: ['Dry'] } },
    { filterValues: { ...values, water_resistance: false } },
  ].map((patch, i) => ({ ...product, ...patch, sku: 'near-' + i })),
];
const q: Query = {
  categoryUids: ['sun'],
  filters: {
    brand: ['Vichy'],
    price: { min: 50, max: 100 },
    spf: ['50'],
    skin_type: ['Sensitive'],
    water_resistance: true,
  },
};
const run = (filters: Query['filters'] = {}, data = [product]) =>
  search(data, groups, fields, { filters });
test('AT-01/02/03/04 imported option, path and overlapping category choices', () => {
  expect(hierarchy(groups).paths.get('sun')).toEqual(path);
  expect(run({ category: ['care', 'skin'] }).total).toBe(1);
  expect(
    run({}, rows).facets.find((f) => f.key === 'brand')?.options,
  ).toContainEqual(expect.objectContaining({ value: 'Other', count: 1 }));
  expect(
    hierarchy([{ uid: 'loop', parent: 'loop', name: 'x' }]).paths.size,
  ).toBe(0);
});
test('AT-05/06/07/08/18/19 definitions, inheritance, moves and local exclusions', () => {
  expect(resolve(spf, path).required).toBe(true);
  expect(
    resolve(
      { ...spf, rules: [rule, { ...rule, uid: 'sun', enabled: false }] },
      path,
    ).enabled,
  ).toBe(false);
  expect(completion(fields, path, values).applicable).toContain('spf');
  expect(
    run({ spf: '50' }, [{ ...rows[1], balanceCategoryUid: 'care' }]).total,
  ).toBe(0);
  expect(rows[1].filterValues).toEqual(values);
  expect(
    search(
      [product],
      groups.map((g) => ({ ...g, name: 'renamed' })),
      fields,
      q,
    ).total,
  ).toBe(1);
});
test('AT-11/12 OR within, AND across, self-excluding counts', () => {
  expect(run({ brand: ['Vichy', 'Other'] }, rows).total).toBe(7);
  const out = run({ brand: 'Vichy', spf: '50' }, rows);
  expect(out.total).toBe(5);
  expect(out.facets.find((f) => f.key === 'spf')?.options).toContainEqual(
    expect.objectContaining({ value: '30', count: 1 }),
  );
});
test('AT-09/10/13/24/26/29 persist patch, replay Balance item, change brand and clear last value', async () => {
  // Isolated model double implements the same targeted writes used by the controller.
  const db = new Map(rows.map((p) => [p.sku, structuredClone(p)]));
  const read = () => db.get(raw.Code)!;
  const find = (get: () => unknown) => () => ({
    lean: async () => structuredClone(get()),
  });
  const model = {
    find: find(() => Array.from(db.values())),
    findById: find(read),
    updateOne: async (
      _: unknown,
      u: Record<string, Record<string, unknown>>,
    ) => {
      const data = structuredClone(read().filterValues || {});
      for (const [k, v] of Object.entries(u.$set || {}))
        Object.assign(data, { [k.slice(13)]: v });
      for (const k of Object.keys(u.$unset || {})) delete data[k.slice(13)];
      db.set(raw.Code, { ...read(), filterValues: data });
      return { matchedCount: 1 };
    },
  };
  const api = new HybridController(
    { find: find(() => fields) } as never,
    {
      find: find(() =>
        groups.map((g) => ({
          ...g,
          balanceUid: g.uid,
          balanceParentUid: g.parent,
        })),
      ),
    } as never,
    model as never,
  );
  async function check(expected: string[]) {
    const out = await api.query(q);
    expect(out.total).toBe(expected.length);
    expect(out.products.map((p) => p.sku)).toEqual(expected);
  }
  const save = (v: unknown) =>
    api.assign('a'.repeat(24), { values: { spf: v } });
  const sync = (Brand: string) => {
    const patch = mapBalanceItemToProduct({ ...raw, Brand }, 0, [raw]);
    db.set(raw.Code, { ...read(), ...patch });
  };

  const mock = jest
    .spyOn(global, 'fetch')
    .mockImplementation(
      async (_url, init) =>
        new Response(
          JSON.stringify(await api.query(JSON.parse(String(init?.body)))),
        ),
    );
  try {
    const input = {
      page: 1,
      limit: 24,
      sort: 'popular',
      filters: { ...q.filters, category: ['sun'] },
    };
    const signal = new AbortController().signal;
    const a = await web('https://example.invalid', input, signal);
    const b = await mobile('https://example.invalid', input, signal);
    expect(a).toEqual(b);
    expect(a.total).toBe(1);
    expect(a.products.map((p) => p.sku)).toEqual(['DEMO-01']);
    expect(mock.mock.calls.map((c) => c[0])).toEqual(
      Array(2).fill('https://example.invalid/filter-fields/hybrid/search'),
    );
  } finally {
    mock.mockRestore();
  }
  await check(['DEMO-01']);
  await save('30');
  await check([]);
  sync('Other');
  sync('Other');
  expect(db.size).toBe(7);
  expect(read().filterValues?.spf).toBe('30');
  await save('50');
  await check([]);
  sync('Vichy');
  await check(['DEMO-01']);
  expect(read().filterValues).toEqual(values);
  db.set(raw.Code, { ...read(), filterValues: { spf: '50' } });
  await save(null);
  expect(read().filterValues).toEqual({});
});
test('AT-14/15/16/17 discounts, inclusive bounds, units and unknown', () => {
  for (const price of [50, 100])
    expect(
      run({ price: { min: 50, max: 100 } }, [{ ...product, price }]).total,
    ).toBe(1);
  expect(
    run({ price: { max: 60 } }, [{ ...product, balanceDiscountPercent: 20 }])
      .total,
  ).toBe(1);
  expect(run({ packageWeightKg: { min: 0.2, max: 0.25 } }).total).toBe(1);
  expect(run({ prescriptionRequired: false }).total).toBe(1);
  expect(
    run({ prescriptionRequired: false }, [{ ...product, balanceRx: undefined }])
      .total,
  ).toBe(0);
  expect(
    completion(fields, path, { ...values, water_resistance: false }).completed,
  ).toBe(3);
  expect(automatic(product, path).brand).toBe('Vichy');
});
test('AT-20/23/27 facets before paging, distinct SKU with several batches', () => {
  const data = Array.from({ length: 125 }, (_, i) => ({
    ...product,
    sku: String(i),
    balanceItemSeries: [{}, {}],
  })) as Row[];
  const out = search(data, groups, fields, { limit: 20, page: 7 });
  expect(out.total).toBe(125);
  expect(out.products).toHaveLength(5);
  expect(out.facets.find((f) => f.key === 'brand')?.options[0].count).toBe(125);
  expect(run({}, rows).total).toBe(7);
});
test('AT-21/22/28 disabled and renamed definitions, partial completion', () => {
  expect(
    search(
      [product],
      groups,
      fields.map((f) => (f.key === 'spf' ? { ...f, isActive: false } : f)),
      {},
    ).facets.some((f) => f.key === 'spf'),
  ).toBe(false);
  expect(
    search(
      [product],
      groups,
      fields.map((f) => ({ ...f, label: 'new' })),
      q,
    ).total,
  ).toBe(1);
  expect(completion(fields, path, { spf: '50' }).missing).toEqual([
    'skin_type',
    'water_resistance',
  ]);
  expect(changes(fields, path, { spf: '50' })).toEqual({
    $set: { 'filterValues.spf': '50' },
  });
});
test('AT-25 permission gate, source and input validation', () => {
  const can = (role: string, permissions: string[]) =>
    new EditorGuard().canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ user: { role, permissions } }),
      }),
    } as ExecutionContext);
  expect(can('operations', [])).toBe(false);
  expect(can('operations', ['edit_products'])).toBe(true);
  expect(can('consumer', ['edit_products'])).toBe(false);
  expect(can('admin', [])).toBe(true);
  for (const v of [
    { brand: 'X' },
    { spf: '0' },
    { unknown: true },
    { 'a.b': 'x' },
  ])
    expect(() => changes(fields, path, v)).toThrow();
  for (const f of [
    { price: { min: 100, max: 1 } },
    { price: { $lt: 1 } },
    { unknown: true },
    { category: ['bad'] },
    { brand: { $in: [] } },
  ])
    expect(() => run(f)).toThrow();
});

test('AT-13 every near match misses exactly one condition and selected zero counts remain removable', () => {
  const single = [
    { category: ['sun'] },
    ...Object.entries(q.filters!).map(([k, v]) => ({ [k]: v })),
  ];
  expect(
    rows.map((p) => single.filter((f) => run(f, [p]).total === 0).length),
  ).toEqual([0, 1, 1, 1, 1, 1, 1]);
  const out = run({ brand: ['Other'], spf: '50' });
  expect(out.total).toBe(0);
  expect(out.facets.find((f) => f.key === 'brand')?.options).toContainEqual(
    expect.objectContaining({ value: 'Other', count: 0 }),
  );
});
test('AT-05 configuration writes use a stable key, reject invalid rules and keep history', async () => {
  const updateOne = jest.fn();
  const api = new HybridController(
    { find: () => ({ lean: async () => [] }), updateOne } as never,
    {
      find: () => ({
        lean: async () =>
          groups.map((g) => ({
            ...g,
            balanceUid: g.uid,
            balanceParentUid: g.parent,
          })),
      }),
    } as never,
    {} as never,
  );
  const req = { user: { id: 'admin', role: 'admin' } } as never;
  await api.configure('spf', { field: spf }, req);
  expect(updateOne).toHaveBeenCalledWith(
    { key: 'spf' },
    expect.objectContaining({
      $push: { history: expect.objectContaining({ by: 'admin' }) },
    }),
    expect.anything(),
  );
  await expect(
    api.configure('spf', { field: { ...spf, rules: [rule, rule] } }, req),
  ).rejects.toThrow();
  await expect(
    api.configure('spf', { field: { ...spf, options: ['30', '30'] } }, req),
  ).rejects.toThrow();
  expect(updateOne).toHaveBeenCalledTimes(1);
});

test('AT-25 Nest validation denies unknown parameters, bad paging and raw paths', async () => {
  const { ValidationPipe } =
    jest.requireActual<typeof import('@nestjs/common')>('@nestjs/common');
  const { SearchDto } = jest.requireActual<
    typeof import('./hybrid.controller')
  >('./hybrid.controller');
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: true },
  });
  const validate = (v: unknown) =>
    pipe.transform(v, { type: 'body', metatype: SearchDto });
  await expect(validate({ criteria: { $where: 'invalid' } })).rejects.toThrow();
  await expect(validate({ page: 0 })).rejects.toThrow();
  await expect(validate({ limit: 101 })).rejects.toThrow();
  await expect(validate(q)).resolves.toMatchObject(q);
  expect(() => changes(fields, path, { 'spf.extra': '50' })).toThrow();
});

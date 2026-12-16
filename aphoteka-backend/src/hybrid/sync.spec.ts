jest.mock('../balance/balance-exchange.service', () => ({
  BalanceExchangeService: class {},
}));
import { BalanceProductsSyncService } from '../products/balance-products-sync.service';
import { Logger } from '@nestjs/common';

test('AT-01/02/03/10/19/26/27 repeated scheduled upserts preserve custom data and reject an invalid tree', async () => {
  const item = {
    uid: 'i',
    Group: 'leaf',
    Name: 'Product',
    Code: 'sku1',
    Brand: 'A',
    Price: 90,
    Filters: { spf: 'bad' },
  };
  const root = { uid: 'root', IsGroup: true, Name: 'Skin / care', Group: '' };
  const groups = [
    root,
    { uid: 'leaf', Name: 'Sun', IsGroup: true, Group: 'root' },
    { uid: 'empty', Name: 'Empty', Group: 'root', IsGroup: true },
  ];
  const exchange = {
    fetchBalanceItemsSeriesForItemForSync: async () => [
      { SeriesNumber: '1' },
      { SeriesNumber: '2' },
    ],
    fetchBalanceDiscountsForSync: async () => [],
    fetchBalanceExchangeStocksForSync: async () => [],
    fetchBalanceWarehousesForSync: async () => [],
    fetchBalanceItemPricingForSync: async () => [],
    fetchBalanceItemsSeriesFullListForSync: async () => [],
    fetchBalanceStocksForSync: async () => [...groups, item],
    fetchBalancePricesByUuidForSync: async () => [],
    fetchBalancePricesForSync: async () => [],
  };
  const stored = new Map([['sku1', { filterValues: { spf: '50' } }]]);
  const session = {};
  const db = { transaction: async (callback) => callback(session) };
  const products = {
    db,
    bulkWrite: jest.fn(async (writes, options) => {
      expect(options.session).toBe(session);
      for (const {
        updateOne: {
          filter: { sku },
          update,
        },
      } of writes) {
        expect(update.$unset).not.toHaveProperty('filterValues');
        expect(update.$set).not.toHaveProperty('filterValues');
        stored.set(sku, { ...stored.get(sku), ...update.$set });
      }
      return { matchedCount: writes.length, upsertedCount: 0 };
    }),
  };
  const records = new Map();
  const categories = {
    find: () => ({
      session: () => ({
        lean: () => ({ exec: async () => [...records.values()] }),
      }),
    }),
    create: async ([p]) => {
      const doc = { ...p, _id: p.balanceUid };
      records.set(doc._id, doc);
      return [{ toObject: () => doc }];
    },
    findByIdAndUpdate: (id, patch) => ({
      lean: () => ({
        exec: async () => {
          const p = { ...records.get(id), ...(patch.$set || patch) };
          records.set(id, p);
          return p;
        },
      }),
    }),
    updateMany: async () => ({}),
  };
  const service = new BalanceProductsSyncService(
    products as never,
    categories as never,
    exchange as never,
    {} as never,
  );
  expect((await service.syncFromBalance()).ok).toBe(true);
  item.Brand = 'B';
  root.Name = 'Revised';
  expect((await service.syncFromBalance()).ok).toBe(true);
  expect(stored.size).toBe(1);
  expect(stored.get(item.Code)).toMatchObject({
    productNameBrand: 'B',
    filterValues: { spf: '50' },
    balanceCategoryUid: 'leaf',
  });
  expect(records.size).toBe(3);
  expect(records.get('root').name).toBe('Revised');
  root.Group = 'leaf';
  const log = jest
    .spyOn(Logger.prototype, 'error')
    .mockImplementation(() => undefined);
  try {
    expect((await service.syncFromBalance()).ok).toBe(false);
  } finally {
    log.mockRestore();
  }
  expect(products.bulkWrite).toHaveBeenCalledTimes(2);
});

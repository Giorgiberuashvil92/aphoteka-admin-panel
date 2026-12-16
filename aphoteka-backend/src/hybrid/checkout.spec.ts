jest.mock('../bog/bog-balance-sale.service', () => ({
  BogBalanceSaleService: class {},
}));
jest.mock('../bog/bog-payments.service', () => ({
  BogPaymentsService: class {},
}));
jest.mock('../buyers/buyers.service', () => ({ BuyersService: class {} }));
jest.mock('../warehouses/warehouses.service', () => ({
  WarehousesService: class {},
}));
jest.mock('../quickshipper/quickshipper.service', () => ({
  QuickshipperService: class {},
}));
import { OrdersService } from '../orders/orders.service';
import {
  buildBogExternalOrderIdForStatement,
  buildBogExternalOrderIdForDeliveryRedispatch,
  parseMongoOrderIdFromDeliveryRedispatchBogExternal,
} from '../bog/bog-external-order-id';
import { automatic } from './engine';

// AT-30. No network, payment simulation, accounting or warehouse side effects.
test('Public discounted price agrees with order creation and BOG IDs stay stable', async () => {
  const id = '123456789012345678abcdef';
  const p = {
    _id: id,
    price: 100,
    balanceDiscountPercent: 10,
    salesDiscountPercent: 20,
    sku: 'TEST',
    name: 'Sample',
  };
  const create = jest.fn(async (order) => order);
  const products = {
    find: () => ({ select: () => ({ exec: async () => [p] }) }),
  };
  const service = new OrdersService(
    { create } as never,
    products as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { findByUserId: async () => null } as never,
  );
  const price = automatic(p, []).price;
  expect(price).toBe(80);
  const result = await service.create(id, {
    items: [
      { productId: id, productName: p.name, unitPrice: price, quantity: 2 },
    ],
    shippingAddress: 'fixture',
    phoneNumber: 'fixture',
    deliveryPrice: 2,
  });
  expect(result.totalAmount).toBe(162);
  expect(create).toHaveBeenCalledTimes(1);
  expect(buildBogExternalOrderIdForStatement(id)).toBe('ORD-ABCDEF');
  const ref = buildBogExternalOrderIdForDeliveryRedispatch(id);
  expect(ref).toBe('ORD-ABCDEF|' + id + '|RD');
  expect(parseMongoOrderIdFromDeliveryRedispatchBogExternal(ref)).toBe(id);
});

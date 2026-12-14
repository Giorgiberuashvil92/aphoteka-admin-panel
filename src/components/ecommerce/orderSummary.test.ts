import { expect, it, vi } from "vitest";
import { OrderStatus, PaymentStatus } from "@/types";
import { ordersApi } from "@/lib/api/orders";
import { api } from "@/lib/api/client";
import { DAY_MS, summarizeOrders } from "./orderSummary";

vi.mock("@/lib/api/client", () => ({ api: { get: vi.fn() } }));
const now = Date.parse("2026-02-20T00:00:00Z");
const order = {
  createdAt: new Date(now),
  status: OrderStatus.CONFIRMED,
  paymentStatus: PaymentStatus.COMPLETED,
  totalAmount: 18.33,
  deliveryFee: 2.31,
};

it("uses a rolling window and ignores invalid or future timestamps", () => {
  const times = [now - DAY_MS, now - DAY_MS + 1, now, now + 1, NaN];
  const rows = times.map((t) => ({ ...order, createdAt: new Date(t) }));
  expect(summarizeOrders(rows, now).total).toBe(2);
});

it("counts pending orders but only sums completed payments in tetri", () => {
  const rows = Object.values(PaymentStatus).map((paymentStatus) => ({
    ...order,
    paymentStatus,
  }));
  expect(summarizeOrders(rows, now)).toEqual({
    total: 5,
    paid: 1,
    paidTetri: 1833,
    productTetri: 1602,
    warehouse: 5,
    shipped: 0,
    closed: 0,
  });
});

it("includes delivered shipments and keeps failed and cancelled orders separate", () => {
  const rows = Object.values(OrderStatus).map((status) => ({
    ...order,
    status,
  }));
  expect(summarizeOrders(rows, now)).toMatchObject({
    total: 7,
    shipped: 2,
    warehouse: 3,
    closed: 2,
  });
});

it("uses the Orders payment and status mappings and both delivery charges", async () => {
  const raw = {
    status: "shipped",
    totalAmount: 15.01,
    deliveryPrice: 1.2,
    deliveryServiceFee: 0.3,
  };
  const dated = { ...raw, createdAt: new Date(now).toISOString() };
  vi.mocked(api.get).mockResolvedValueOnce([
    raw,
    dated,
    { ...dated, bogProductsRefundAt: dated.createdAt },
    { ...dated, bogPaymentStatus: "rejected" },
  ]);
  const rows = await ordersApi.getDashboardOrders(now - DAY_MS);
  expect(api.get).toHaveBeenCalledWith("/orders/admin/all");
  expect(summarizeOrders(rows, now)).toMatchObject({
    total: 3,
    shipped: 3,
    paid: 1,
    paidTetri: 1501,
    productTetri: 1351,
  });
});

it("distinguishes an empty list from an invalid response", async () => {
  expect(summarizeOrders([], now)).toEqual({
    total: 0,
    paid: 0,
    paidTetri: 0,
    productTetri: 0,
    warehouse: 0,
    shipped: 0,
    closed: 0,
  });
  vi.mocked(api.get).mockResolvedValueOnce(null);
  await expect(ordersApi.getDashboardOrders(now - DAY_MS)).rejects.toThrow();
});

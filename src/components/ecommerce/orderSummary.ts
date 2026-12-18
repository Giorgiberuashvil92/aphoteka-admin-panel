import { type Order, OrderStatus, PaymentStatus } from "@/types";

export const DAY_MS = 24 * 60 * 60 * 1000;
type SummaryRow = Pick<
  Order,
  "createdAt" | "status" | "paymentStatus" | "totalAmount" | "deliveryFee"
>;

export function summarizeOrders(rows: SummaryRow[], now: number) {
  const result = {
    total: 0,
    paid: 0,
    paidTetri: 0,
    productTetri: 0,
    shipped: 0,
    warehouse: 0,
    closed: 0,
  };
  for (const row of rows) {
    const time = row.createdAt.getTime();
    if (!(time > now - DAY_MS && time <= now)) continue;
    result.total++;
    if (row.paymentStatus === PaymentStatus.COMPLETED) {
      const amount = Math.round(row.totalAmount * 100);
      const delivery = Math.round(row.deliveryFee * 100);
      if (!Number.isSafeInteger(amount) || !Number.isSafeInteger(delivery)) {
        throw new Error("Invalid order amount");
      }
      result.paid++;
      result.paidTetri += amount;
      result.productTetri += amount - delivery;
    }
    // Fulfillment is independent of payment, just like the two columns in Orders.
    switch (row.status) {
      case OrderStatus.OUT_FOR_DELIVERY:
      case OrderStatus.DELIVERED:
        result.shipped++;
        break;
      case OrderStatus.CREATED:
      case OrderStatus.CONFIRMED:
      case OrderStatus.PACKED:
        result.warehouse++;
        break;
      case OrderStatus.CANCELLED:
      case OrderStatus.FAILED:
        result.closed++;
    }
  }
  return result;
}

// The optional historical view uses Georgia's business day, independent of browser timezone.
const businessDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Tbilisi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function orderPeriods(rows: SummaryRow[], now: number) {
  const valid = rows.filter((row) => row.createdAt.getTime() <= now);
  const recent = valid.filter((row) => row.createdAt.getTime() > now - DAY_MS);
  const latest = valid.reduce(
    (max, row) => Math.max(max, row.createdAt.getTime()),
    -Infinity,
  );
  const day = Number.isFinite(latest) ? businessDate.format(latest) : null;
  const end = day ? Date.parse(day + "T23:59:59.999+04:00") : now;
  const history = valid.filter(
    (row) =>
      row.createdAt.getTime() > end - DAY_MS && row.createdAt.getTime() <= end,
  );
  return {
    current: { rows: recent, summary: summarizeOrders(recent, now) },
    historical: day
      ? {
          label: new Date(latest).toLocaleDateString("en-US", {
            timeZone: "Asia/Tbilisi",
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
          rows: history,
          summary: summarizeOrders(history, end),
        }
      : null,
  };
}

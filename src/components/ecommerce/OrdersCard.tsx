"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BoxIconLine } from "@/icons";
import { ordersApi } from "@/lib/api/orders";
import { orderPeriods } from "./orderSummary";

type Periods = ReturnType<typeof orderPeriods>;
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "GEL",
  currencyDisplay: "narrowSymbol",
});

function OrdersSummary({ periods }: { periods: Periods | null | undefined }) {
  const [historical, setHistorical] = useState(false);
  const [details, setDetails] = useState(false);
  const period =
    historical && periods?.historical ? periods.historical : periods?.current;
  const summary = period?.summary;
  return (
    <section
      aria-label="Order summary"
      className="min-w-0 rounded-2xl border border-gray-200 bg-white px-4 py-3 dark:border-gray-800 dark:bg-white/[0.03]"
    >
      <header className="flex flex-wrap items-center justify-between gap-1">
        <Link
          href="/orders"
          className="flex items-center gap-1.5 text-sm font-semibold text-gray-800 hover:underline dark:text-white/90"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-800 [&>svg]:size-5">
            <BoxIconLine />
          </span>
          Orders ↗
        </Link>
        <select
          aria-label="Orders period"
          className="max-w-full cursor-pointer rounded-lg bg-gray-50 px-1 py-1 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-200"
          value={historical && periods?.historical ? "history" : "current"}
          onChange={(e) => {
            setHistorical(e.target.value === "history");
            setDetails(false);
          }}
        >
          <option value="current">Last 24 hours</option>
          {periods?.historical && (
            <option value="history">{periods.historical.label}</option>
          )}
        </select>
      </header>
      <div
        aria-live="polite"
        className="mt-2 min-h-[104px] text-xs text-gray-500 dark:text-gray-400"
      >
        {summary && period ? (
          <>
            {details ? (
              <div className="h-[94px] overflow-y-auto">
                {!period.rows.length && (
                  <p className="py-2">No orders in this period.</p>
                )}
                {period.rows.map((row, i) => (
                  <div
                    key={i}
                    className="flex justify-between gap-1 border-b border-gray-100 py-1.5 capitalize dark:border-gray-700"
                  >
                    <span>
                      {row.status === "out_for_delivery"
                        ? "Shipped"
                        : row.status === "created"
                          ? "Awaiting confirmation"
                          : row.status}{" "}
                      ·{" "}
                      {row.paymentStatus === "completed"
                        ? "Paid"
                        : row.paymentStatus}
                    </span>
                    <b className="text-gray-800 dark:text-white">
                      {money.format(row.totalAmount)}
                    </b>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap justify-between gap-1">
                  <div className="min-w-0 break-words">
                    Paid products
                    <p className="text-xl font-bold tabular-nums text-gray-900 dark:text-white">
                      {money.format(summary.productTetri / 100)}
                    </p>
                    <p>
                      {money.format(summary.paidTetri / 100)} incl. delivery
                    </p>
                  </div>
                  <div className="text-right">
                    Orders
                    <p className="text-xl font-bold tabular-nums text-gray-900 dark:text-white">
                      {summary.total}
                    </p>
                    <p>{summary.paid} paid</p>
                  </div>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
                >
                  <span
                    className="bg-brand-500"
                    style={{
                      width:
                        (100 * summary.shipped) / (summary.total || 1) + "%",
                    }}
                  />
                  <span
                    className="bg-warning-400"
                    style={{
                      width:
                        (100 * summary.warehouse) / (summary.total || 1) + "%",
                    }}
                  />
                </div>
                <div className="mt-1 flex flex-wrap justify-between gap-1">
                  <span className="flex items-center gap-1">
                    <span className="size-2 rounded-full bg-brand-500" />
                    Shipped{" "}
                    <b className="text-gray-800 dark:text-white">
                      {summary.shipped}
                    </b>
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="size-2 rounded-full bg-warning-400" />
                    In warehouse{" "}
                    <b className="text-gray-800 dark:text-white">
                      {summary.warehouse}
                    </b>
                  </span>
                  {summary.closed > 0 && (
                    <span>
                      Cancelled / failed <b>{summary.closed}</b>
                    </span>
                  )}
                </div>
              </>
            )}
            <button
              type="button"
              aria-expanded={details}
              onClick={() => setDetails(!details)}
              className="mt-1 text-brand-600 hover:underline dark:text-brand-300"
            >
              {details ? "Back to summary" : "Order breakdown"}
            </button>
          </>
        ) : periods === null ? (
          "Orders unavailable. Retrying shortly."
        ) : (
          "Loading orders…"
        )}
      </div>
    </section>
  );
}

export default function OrdersCard() {
  const [periods, setPeriods] = useState<Periods | null>();
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const rows = await ordersApi.getDashboardOrders();
        if (active) setPeriods(orderPeriods(rows, Date.now()));
      } catch {
        if (active) setPeriods(null);
      } finally {
        loading = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return <OrdersSummary periods={periods} />;
}

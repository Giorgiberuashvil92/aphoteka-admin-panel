"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BoxIconLine } from "@/icons";
import { ordersApi } from "@/lib/api/orders";
import { DAY_MS, summarizeOrders } from "./orderSummary";

type Summary = ReturnType<typeof summarizeOrders>;
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "GEL",
  currencyDisplay: "narrowSymbol",
});

export function OrdersSummary({
  summary,
}: {
  summary: Summary | null | undefined;
}) {
  return (
    <section
      aria-label="Orders in the last 24 hours"
      className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03] md:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/orders"
          className="flex items-center gap-2 font-semibold text-gray-800 hover:underline dark:text-white/90"
        >
          <span className="flex size-9 items-center justify-center rounded-xl bg-gray-100 dark:bg-gray-800">
            <BoxIconLine />
          </span>
          Orders ↗
        </Link>
        <span className="text-xs text-gray-500 dark:text-gray-400">
          Last 24 hours
        </span>
      </header>
      <div
        aria-live="polite"
        className="mt-4 text-sm text-gray-500 dark:text-gray-400"
      >
        {summary ? (
          <>
            <div className="flex flex-wrap justify-between gap-3">
              <div>
                Paid products
                <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                  {money.format(summary.productTetri / 100)}
                </p>
                <p className="text-xs">
                  {money.format(summary.paidTetri / 100)} incl. delivery
                </p>
              </div>
              <div>
                Orders
                <p className="text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
                  {summary.total}
                </p>
                <p className="text-xs">{summary.paid} paid</p>
              </div>
            </div>
            <div
              aria-hidden="true"
              className="mt-4 flex h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-gray-800"
            >
              <span
                className="bg-brand-500"
                style={{
                  width: (100 * summary.shipped) / (summary.total || 1) + "%",
                }}
              />
              <span
                className="bg-warning-400"
                style={{
                  width: (100 * summary.warehouse) / (summary.total || 1) + "%",
                }}
              />
            </div>
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-brand-500" />
                Shipped{" "}
                <b className="text-gray-800 dark:text-white">
                  {summary.shipped}
                </b>
              </span>
              <span className="flex items-center gap-1.5">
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
        ) : summary === null ? (
          "Orders unavailable. Retrying shortly."
        ) : (
          "Loading orders…"
        )}
      </div>
    </section>
  );
}

export default function OrdersCard() {
  const [summary, setSummary] = useState<Summary | null>();
  useEffect(() => {
    let active = true;
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const rows = await ordersApi.getDashboardOrders(Date.now() - DAY_MS);
        if (active) setSummary(summarizeOrders(rows, Date.now()));
      } catch {
        if (active) setSummary(null);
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
  return <OrdersSummary summary={summary} />;
}

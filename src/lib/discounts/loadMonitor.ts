import {
  fetchBalanceDiscounts,
  fetchBalancePrices,
  fetchBalanceStocks,
} from '@/lib/api/balanceClient';
import { getServerNestApiBaseUrl } from '@/lib/apiBaseUrl';
import { CACHE_KEYS, cacheClear, cacheGet, cacheSet } from './cache';
import { buildDiscountMonitor, getTbilisiClock } from './engine';
import {
  normalizeDiscountRules,
  normalizeItems,
  normalizePrices,
} from './normalize';
import type { CustomerRef, DiscountMonitorResponse } from './types';

async function cachedBalanceFetch<T>(
  key: string,
  fetcher: () => Promise<T>,
  forceRefresh: boolean
): Promise<{ data: T; syncedAt: string }> {
  if (!forceRefresh) {
    const hit = cacheGet<T>(key);
    if (hit) return { data: hit.value, syncedAt: hit.syncedAt };
  }
  const data = await fetcher();
  const syncedAt = getTbilisiClock().iso;
  cacheSet(key, data, syncedAt);
  return { data, syncedAt };
}

async function lookupCustomersByPersonalIds(
  personalIds: string[],
  authHeader?: string | null
): Promise<Map<string, CustomerRef>> {
  const map = new Map<string, CustomerRef>();
  const unique = [...new Set(personalIds.filter((id) => /^\d{11}$/.test(id)))];
  if (unique.length === 0) return map;

  const token =
    authHeader?.replace(/^Bearer\s+/i, '').trim() ||
    process.env.ADMIN_API_JWT?.trim() ||
    process.env.NEXT_PUBLIC_ADMIN_JWT?.trim() ||
    '';

  if (!token) return map;

  const base = getServerNestApiBaseUrl();
  await Promise.all(
    unique.map(async (personalId) => {
      try {
        const res = await fetch(
          `${base}/users/lookup-by-personal-id?personalId=${encodeURIComponent(personalId)}`,
          {
            cache: 'no-store',
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          id?: string;
          personalId?: string;
          fullName?: string;
        };
        if (!data.id || !data.personalId) return;
        map.set(data.personalId, {
          customerId: data.id,
          name: data.fullName || data.id,
          personalId: data.personalId,
        });
      } catch {
        // Nest მიუწვდომელია — buyer_not_found დარჩება
      }
    })
  );
  return map;
}

export async function loadDiscountMonitor(options: {
  at?: string;
  refresh?: boolean;
  authHeader?: string | null;
}): Promise<DiscountMonitorResponse> {
  const forceRefresh = options.refresh === true;
  if (forceRefresh) {
    cacheClear(CACHE_KEYS.discounts);
    cacheClear(CACHE_KEYS.items);
    cacheClear(CACHE_KEYS.prices);
  }

  const [discounts, items, prices] = await Promise.all([
    cachedBalanceFetch(
      CACHE_KEYS.discounts,
      fetchBalanceDiscounts,
      forceRefresh
    ),
    cachedBalanceFetch(CACHE_KEYS.items, fetchBalanceStocks, forceRefresh),
    cachedBalanceFetch(CACHE_KEYS.prices, fetchBalancePrices, forceRefresh),
  ]);

  const syncedAt = [discounts.syncedAt, items.syncedAt, prices.syncedAt].sort().at(-1)!;

  const rules = normalizeDiscountRules(discounts.data);
  const normalizedItems = normalizeItems(items.data);
  const normalizedPrices = normalizePrices(prices.data);

  const personalIds = rules
    .map((r) => r.buyerPersonalId)
    .filter((id): id is string => !!id);

  const customersByPersonalId = await lookupCustomersByPersonalIds(
    personalIds,
    options.authHeader
  );

  console.info('[discount-monitor] sync', {
    time: syncedAt,
    ruleCount: rules.length,
    productCount: normalizedItems.filter((i) => !i.isGroup && !i.isDeleted)
      .length,
    priceCount: normalizedPrices.length,
    at: options.at ?? 'now',
    refresh: forceRefresh,
  });

  return buildDiscountMonitor({
    rules,
    items: normalizedItems,
    prices: normalizedPrices,
    customersByPersonalId,
    at: options.at,
    balanceSyncedAt: syncedAt,
  });
}

import { BALANCE_CACHE_TTL_MS } from './constants';

type CacheEntry<T> = {
  value: T;
  expiresAt: number;
  syncedAt: string;
};

const store = new Map<string, CacheEntry<unknown>>();

export function cacheGet<T>(key: string): CacheEntry<T> | null {
  const hit = store.get(key) as CacheEntry<T> | undefined;
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    store.delete(key);
    return null;
  }
  return hit;
}

export function cacheSet<T>(
  key: string,
  value: T,
  syncedAt: string,
  ttlMs = BALANCE_CACHE_TTL_MS
): void {
  store.set(key, {
    value,
    syncedAt,
    expiresAt: Date.now() + ttlMs,
  });
}

export function cacheClear(key?: string): void {
  if (key) store.delete(key);
  else store.clear();
}

export const CACHE_KEYS = {
  discounts: 'balance:discounts',
  items: 'balance:items',
  prices: 'balance:prices',
} as const;
